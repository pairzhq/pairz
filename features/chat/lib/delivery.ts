/**
 * Delivering a message, in the commit that writes it: the turns it starts and the waits it
 * checks off (`deliver`). And agents' answers: to what started their turn, back where work
 * handed over came from, and what a turn that ended without finishing leaves.
 */
import {
  type Collection,
  type Context,
  grant,
  personOf,
  type TransactionScope,
} from "../../../runtime/mod.ts";
import type { LlmState } from "../../models/contract.ts";
import type { Approval } from "../collections/approval.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsNamed, NO_ANSWER, now, SEND } from "./agents.ts";
import { awaitOf, checkOff } from "./awaits.ts";
import type { Replied } from "../actions/chat.replied.ts";
import { originOf } from "./origin.ts";
import { placeOfThread } from "./acting.ts";
import { limitReached } from "./send.ts";
import { chatOf, chatOfId, placeIn } from "./chat-of.ts";
import { noted, startedWith } from "./summary.ts";
import { beyond, spaceAt } from "../../spaces/contract.ts";
import { cameWith, DELEGATED, type Step, type Told, type Turn } from "./types.ts";

/** What a call that never returned says, in the step a turn keeps when it ends without it. */
export const CUT_SHORT = "Interrupted before it returned: it may or may not have taken effect. " +
  "Check before calling it again.";

/** What a message that was never sent says there. */
export const NOT_SENT = "Not sent: the turn ended before it was.";

/**
 * The timer a sender's quiet window is (`chat.send`'s `quiet`, see `deliver`): each of their
 * messages sets it again, and nobody else's does.
 */
export const quietId = (thread: string, sender: string, agent: string) =>
  `quiet:${thread}:${sender}:${agent}`;

/** A message, as delivering it reads it. */
type Delivered = Pick<Message, "_id" | "thread" | "from" | "to" | "at"> & Partial<Message>;

/** What writing a message does to one agent: a turn of its own, or what goes back to a run. */
type Done =
  | { start: Turn; quiet?: number }
  | { back: Replied };

/**
 * Writes a message (`write`, the writer's own writes) and delivers it, in one commit: what it
 * does to agents goes in with it, so no Processor runs for it. Every writer of a message to
 * someone calls it: people's and contacts' `chat.send` (routines', WhatsApp's and voice's go
 * through it, and an answer to a card), a run's `chat.post`, an agent's answer, a hand-back.
 *
 * - **A reply to what a run sent with a mode**, said where that run works, goes back to it
 *   (`chat.replied`, as the system): in `await` mode it checks its entry off the step that sent
 *   it, and the run resumes once nothing is left (lib/awaits.ts); else it wakes the run's agent
 *   there (`Turn.woke`). Nothing goes back to a stopped run, but a person's message is still a
 *   turn of its own.
 * - **Anything else** starts a turn for each agent it's to, in its thread (or the subthread hanging
 *   from it): `<message>:<agent>`, or, sent with `quiet`, once its sender has been quiet that long
 *   (`chat.quiet`). A stopped answer, or one with nothing to say, starts nothing. People get no
 *   turns. Nor does a step, a message to nobody, one with no hops (an imported conversation) or
 *   the system's (a job's end wakes its agent itself: `chat.notice`).
 *
 * What it needs to know is read before the commit, as rc.105's delivery was. A reply that
 * lands before the step it checks off is written finds nothing to check off there: it checks
 * again once its commit is in, and the run checks the replies that came meanwhile itself once
 * its step is (chat.turn's `early`), so whichever commits last sees the other.
 *
 * The hop limit is checked as agents send (`chat.post`), the one place a message to an agent
 * is refused: here, a reply past it still checks off what waits on it, but wakes nobody, as in
 * rc.105.
 */
export async function deliver<R>(
  ctx: Context,
  m: Delivered,
  write: (tx: TransactionScope) => Promise<R>,
  /** What it replies to: `replyTo`, read here unless it's given; an answer's, all it answers. */
  answers?: Message[],
): Promise<R> {
  const done = await doneBy(ctx, m, answers);
  const missed: Replied[] = [];
  const result = await ctx.transaction(async (tx) => {
    const written = await write(tx);
    for (const d of done) {
      if ("back" in d) {
        // As the system, for whom the run worked: only it may say whom a run works for.
        const { missed: miss } = await tx.call<{ missed?: true }>("chat.replied", d.back);
        if (miss) missed.push(d.back);
      } else if (d.quiet) {
        // Its sender may write on a while (a customer who writes in bursts): each of their
        // messages sets the timer again, in its place, so the agent answers them all, once.
        tx.schedule("chat.quiet", d.start, {
          at: Date.parse(m.at) + d.quiet,
          id: quietId(d.start.thread, m.from, d.start.agent),
        });
      } else tx.emit("turn.requested", d.start, { id: `${m._id}:${d.start.agent}` });
    }
    return written;
  });
  // Its step wasn't written when it was checked off: again, now that the reply is in.
  for (const { step, entry, home } of missed) {
    if (step && entry) await checkOff(ctx.as(), step, [entry], home);
  }
  return result;
}

/** What writing `m` does to each agent it's to, read before its commit. */
async function doneBy(ctx: Context, m: Delivered, answers?: Message[]): Promise<Done[]> {
  // What people and agents say to someone, from now on.
  if (m.hops === undefined || m.from === "system" || !m.to.length) return [];
  const agents = await agentsNamed(ctx, m.to);
  const named = m.to.filter((name) => agents[name]);
  if (!named.length) return [];
  const system = ctx.as().db.collection<Message>("message");
  // What it replies to, sent by a run that works where it's said: it goes back to that run.
  const replied = answers ?? (m.replyTo ? await system.find({ _id: m.replyTo }) : []);
  const sent = replied.filter((r) =>
    r.mode && r.home?.thread === m.thread && named.includes(r.from)
  );
  const stopped = sent.length
    ? (await system.find({ _id: { $in: sent.map((s) => `${s.turn}:reply`) } }))
      .filter((r) => r.stopped).map((r) => r.turn)
    : [];
  const done: Done[] = [];
  for (const name of named) {
    const mine = sent.filter((s) => s.from === name);
    if (mine.length && !(m.hops === 0 && mine.every((s) => stopped.includes(s.turn)))) {
      const back = await Promise.all(
        mine.filter((s) => !stopped.includes(s.turn)).map((s) => backTo(ctx, m, s)),
      );
      // Each run that waits goes on; the agent is woken once, for what goes on with a person's.
      const [waits, wakes] = [true, false].map((waited) =>
        back.filter((b) => b && !!b.step === waited) as Replied[]
      );
      const wake = wakes.find((b) => b.trigger !== m._id) ?? wakes[0];
      done.push(...[...waits, ...wake ? [wake] : []].map((back) => ({ back })));
      continue;
    }
    if (m.stopped || m.silent) continue;
    // Word along the way from an agent a run of `name` waits on there: that run reads it as it
    // resumes, with the answer. A turn of its own would be another run, beside the one waiting.
    if (await awaiting(system, name, m)) continue;
    done.push({
      start: {
        thread: m.subthread ?? m.thread,
        agent: name,
        trigger: m._id,
        hops: m.hops,
        ...(m.replyTo && m.hops ? { woke: m._id } : {}),
      },
      ...(m.quiet ? { quiet: m.quiet } : {}),
    });
  }
  return done;
}

/**
 * What goes back to the run that sent `sent`, of its reply `m`: the entry it checks off, when the
 * run waits, and what the turn it wakes otherwise answers (`trigger`). A stopped answer still
 * checks off, but wakes nobody; nor does a reply past the hop limit.
 *
 * That turn goes on with what its run was asked when that's still owed an answer: a person's, who
 * reads all that's said of it, or work it had waited for. An agent has its answer already: the
 * turn then answers the reply, so nobody.
 */
async function backTo(ctx: Context, m: Delivered, sent: Message): Promise<Replied | undefined> {
  const home = sent.home!;
  const waited = sent.mode === "await";
  const owed = waited && sent.to.includes(m.from);
  if (!owed && (m.stopped || limitReached(ctx, m.hops ?? 0))) return undefined;
  const asked = m.hops && !waited
    ? await ctx.as().db.collection<Message>("message").findOne({ _id: home.trigger })
    : null;
  return {
    reply: m._id,
    hops: m.hops ?? 0,
    agent: sent.from,
    trigger: m.hops && (waited || asked?.hops === 0) ? home.trigger : m._id,
    ...(owed ? { step: sent.step!, entry: awaitOf(sent._id, m.from) } : {}),
    home,
  };
}

/**
 * Whether `m`, word an agent's run sends along the way (not its answer, nor a question), goes to
 * `agent` where a run of it waits on that agent's answer (its step's `awaits` still has it).
 */
async function awaiting(
  system: Pick<Collection<Message>, "find">,
  agent: string,
  m: Delivered,
): Promise<boolean> {
  // A question (sent waiting on its answer) is answered by a turn: only word that waits on nothing.
  if (!m.turn || !m.hops || m._id === `${m.turn}:reply` || m.subthread || m.mode === "await") {
    return false;
  }
  const asks = await system.find({ from: agent, to: m.from, mode: "await" }, {
    sort: { at: -1 },
    limit: 20,
  });
  const here = asks.filter((a) => a.home?.thread === m.thread && a.step);
  if (!here.length) return false;
  const steps = await system.find({ _id: { $in: [...new Set(here.map((a) => a.step!))] } });
  const open = new Set(steps.flatMap((s) => s.awaits ?? []));
  return here.some((a) => open.has(awaitOf(a._id, m.from)));
}

/**
 * An agent's answer to what its turn was asked, addressed to whoever asked: to nobody when that
 * was an agent's reply (so two agents can't answer each other's answers forever). A turn that
 * failed or was stopped answers too, so whoever waits on it resumes; a stopped one starts nothing
 * new. One that ended with no words answers so (`silent`): the agent that asked is told, in its
 * prompt alone, and a person waiting for it reads a line; a turn woken by what came back
 * (`Turn.woke`) with nothing to add just ends. It keeps the step it was taking (`taking`, as
 * its live document showed it): what each call returned, or that it never did,
 * for people and for its later turns to see. What its tools still asked of
 * people goes from their cards: nothing runs again on a yes now.
 */
export const answer = async (
  ctx: Context,
  t: Turn,
  run: string,
  text: string,
  how: {
    failed?: boolean;
    stopped?: boolean;
    told?: Told[];
    state?: LlmState;
    knew?: string;
    /** What came for it that the turn took in, beside its trigger (`Message.took`). */
    took?: string[];
    /** With no words, it's over all the same: its model had nothing to say. */
    silent?: boolean;
    /** The step it was taking, failed or stopped, as it showed live. */
    taking?: Live;
  } = {},
  /** The turn's thread, when it has it already. */
  known?: Pick<Thread, "in" | "about" | "parent" | "fork">,
  /** The chat the turn's thread belongs to, when the turn worked it out already (`chatOf`). */
  knownChat?: string,
) => {
  // One with nothing in it is a failure, said, unless its model stopped by itself with nothing to
  // say, or did its work through tools (a call hung up, a message sent): then it's over.
  const { silent: may, taking, ...given } = how;
  how = given;
  const silent = !!may && !text.trim();
  if (!text.trim() && !how.failed && !how.stopped && !silent) {
    const { state: _, ...rest } = how;
    text = `${t.agent} failed: ${NOTHING}`;
    how = { ...rest, failed: true };
  }
  const messages = ctx.db.collection<Message>("message");
  const [read, thread] = await Promise.all([
    messages.find({ _id: { $in: [t.trigger, ...how.took ?? []] } }),
    known ?? ctx.db.collection<Thread>("thread").findOne({ _id: t.thread }),
  ]);
  // A turn ending this way may have been taking a step: it's kept.
  const open = (how.failed || how.stopped) && taking?.calls.length && taking.step !== undefined
    ? taking
    : undefined;
  const trigger = read.find((m) => m._id === t.trigger);
  const place = placeIn({ _id: t.thread, in: thread?.in });
  // What it answers: all it read but what came back of its own work (an agent's reply, a job's
  // end), and what has an answer already that this adds nothing to.
  const asked = read.filter((m) =>
    !(m.replyTo && m.hops) && m.from !== "system" && !(m === trigger && silent && t.woke)
  );
  const back = trigger && asked.includes(trigger) && trigger.expectReply !== false
    ? trigger.back
    : undefined;
  const to = [...new Set(asked.flatMap((m) => m.back || m.from === t.agent ? [] : [m.from]))];
  const reply = {
    _id: `${run}:reply`,
    thread: t.thread,
    ...(place ? { in: place } : {}),
    from: t.agent,
    // Handed over from another space, it goes back there instead (below).
    to,
    text,
    replyTo: t.trigger,
    hops: t.hops + 1,
    turn: run,
    ...(how.failed ? { failed: true } : {}),
    ...(how.stopped ? { stopped: true } : {}),
    // Said to a person who waits for it; an agent alone reads that there was nothing to say.
    ...(silent
      ? { silent, ...(asked.some((m) => !m.hops && to.includes(m.from)) ? {} : { private: true }) }
      : {}),
    // What it was told this turn, when it's the turn's first message.
    ...(how.told?.length ? { told: how.told } : {}),
    // Its model's state (its thinking), for that model's next calls: private, like `told`.
    ...(how.state ? { state: how.state } : {}),
    // How far its turn had read this thread, and what it took in.
    ...(how.knew ? { knew: how.knew } : {}),
    ...(how.took?.length ? { took: how.took } : {}),
    at: now(),
  };
  // Handed over from another space: the answer goes back there too, where its sender waits, when
  // everyone there could see all this work may read (from someone's own Personal space, they do).
  // Otherwise, whoever handed it over says where it goes (`asked`): back there, or to them alone.
  const wider = back ? await beyond(ctx, `thread:${back.thread}`) : undefined;
  const asker = wider ? personOf(ctx.actor) : undefined;
  const returned = back && !wider ? backOf(reply, trigger!, back, place) : undefined;
  // What it handed back without asking, which nobody can be asked about: a word that it didn't.
  const kept = back && wider && !asker ? keptOf(reply, trigger!, back, place, {}) : undefined;
  const ask = back && wider && asker
    ? {
      _id: `${run}:back`,
      owner: asker,
      for: asker,
      agent: t.agent,
      thread: back.thread,
      ...(back.in ? { in: back.in } : {}),
      work: BACK,
      on: wider.to,
      // Where, and to how many: views say what it asks in the reader's words.
      detail: wider.named,
      name: wider.named,
      people: wider.people,
      ...(text.trim() ? { preview: shortly(text) } : {}),
      answers: ["here", "me"],
      reply: reply._id,
      ...(originOf(ctx.actor) ? { origin: originOf(ctx.actor) } : {}),
      status: "pending",
      at: now(),
    }
    : undefined;
  // Back where it came from, which the agent doesn't work in: a grant of its own, on the record.
  const there = await placed(ctx, returned ?? kept);
  const writer = there ? ctx.as(grant("chat.hand-back")) : ctx;
  // The chats they're said in (each the conversation's own, its notes', a subthread's): archived,
  // they come back with them. Most often none is read for it (see chatOf).
  const system = ctx.as().db;
  const chat = knownChat ?? await chatOf(system, { _id: t.thread, ...thread });
  const home = there ? await chatOfId(system, there.thread) : undefined;
  // What it starts, or checks off, is where it goes: back where it came from, or here.
  await deliver(writer, there ?? reply, async (tx) => {
    // What showed live while it was written becomes the reply.
    await tx.db.collection("live").deleteOne({ _id: run }, NO_ANSWER);
    if (open) await tx.db.collection("message").insertOne(stepOf(open, run, place));
    await tx.db.collection("message").insertOne(reply);
    await noted(tx, reply, chat);
    if (there) {
      await tx.db.collection("message").insertOne(there);
      await noted(tx, there, home);
    }
    if (ask) await tx.db.collection("approval").insertOne(ask);
  }, there ? undefined : asked);
  // Ended without finishing: what its tools asked people waits on nothing now (as Stop's halt).
  if (how.failed || how.stopped) await unasked(ctx, run);
};

/**
 * Whether the work a turn goes on with was stopped (`chat.stop`) since it was asked: where it
 * works, or where any run it worked for did, up to a person's message. Then what came back of it
 * (a job's end) is said, and wakes nobody.
 */
export async function stoppedSince(ctx: Context, t: Turn): Promise<boolean> {
  const { db } = ctx.as();
  const messages = db.collection<Message>("message");
  let asked = await messages.findOne({ _id: t.trigger });
  const since = asked?.at;
  for (let where: string | undefined = t.thread; since && where;) {
    const thread = await db.collection<Thread>("thread").findOne({ _id: where });
    if (thread?.stopped && thread.stopped >= since) return true;
    where = asked?.home?.thread;
    asked = asked?.home ? await messages.findOne({ _id: asked.home.trigger }) : null;
  }
  return false;
}

/** What `messages`, a run's, say it took in as it worked (`Message.took`). */
export const tookBy = (messages: Pick<Message, "took">[]): string[] =>
  messages.flatMap((m) => m.took ?? []);

/**
 * Whether a turn, asked for at `since`, has nothing left to do: its run (`run`) is over, or another
 * run of its agent here took in what started it. That one answers it, or did (its answer has it):
 * one stopped as it took it in, once its answer was written, doesn't.
 */
export async function isDone(ctx: Context, t: Turn, run: string, since: string): Promise<boolean> {
  const messages = ctx.db.collection<Message>("message");
  const mine = `${run}:reply`;
  const took = { thread: t.thread, at: { $gte: since }, from: t.agent, took: cameWith(t) };
  // Apart: SQLite reads every message for one or the other.
  const found = (await Promise.all([{ _id: mine }, ...(t.turn ? [] : [took])]
    .map((filter) => messages.find(filter)))).flat();
  const answers = [...new Set(found.map((m) => `${m.turn}:reply`))];
  if (!answers.length || found.some((m) => answers.includes(m._id))) return answers.length > 0;
  const over = await messages.find({ _id: { $in: answers } }, { projection: { _id: 1 } });
  return over.length < answers.length;
}

/** The cards still asking what `run`'s tools asked people (its questions): gone, as the system. */
async function unasked(ctx: Context, run: string) {
  const system = ctx.as().db;
  const questions = await system.collection<Message>("message").find(
    { turn: run, mode: "await", step: { $exists: true } },
    { projection: { _id: 1 } },
  );
  if (!questions.length) return;
  await system.collection("approval").deleteMany({
    question: { $in: questions.map((m) => m._id) },
    status: "pending",
  });
}

/** What anyone in the chat reads of an answer that came empty. */
const NOTHING = "its model answered with nothing, so there's no answer. Try again in a moment.";

/** An ask about an answer handed back (`approval.work`): post it where it came from, or not. */
export const BACK = "back";

/** The most of an answer its ask shows. */
const PREVIEW = 600;
const shortly = (text: string) =>
  text.length > PREVIEW ? `${text.slice(0, PREVIEW - 1).trimEnd()}…` : text;

/** Where an answer handed back came from, as its message there says it: the other space's chat. */
const viaOf = (reply: Pick<Message, "thread">, back: Back, space?: string) => ({
  kind: DELEGATED,
  name: (back.from ?? "Another space").slice(0, 120),
  path: `/thread/${encodeURIComponent(reply.thread)}${
    spaceAt(space) ? `?in=${encodeURIComponent(space!)}` : ""
  }`,
});

type Back = NonNullable<Message["back"]>;

/**
 * An answer, as it goes back where its work was handed over from (`back`):
 * the same words, to whoever handed it over, saying where it came from. It
 * replies to the message that handed it over: it goes back to its sender's run.
 */
const backOf = (
  reply: Message & { hops: number },
  trigger: Pick<Message, "from">,
  back: Back,
  space?: string,
): Message & { hops: number } => {
  const { told: _, state: __, knew: ___, in: ____, took: _____, ...copy } = reply;
  return {
    ...copy,
    _id: `${reply.turn}:back`,
    thread: back.thread,
    to: [trigger.from],
    via: viaOf(reply, back, space),
  };
};

/** What's handed back, where the chat it goes to is now: who sees it may have changed since. */
async function placed<M extends Message>(ctx: Context, m?: M): Promise<M | undefined> {
  const place = m && await placeOfThread(ctx, m.thread);
  return m && { ...m, ...(place ? { in: place } : {}) };
}

/**
 * Not the answer, where its work was handed over from: a word that it went
 * elsewhere (`held`: to `for` alone, or nowhere), none of what it said, so
 * whoever waits there on it goes on without it. Views say it in the
 * reader's words.
 */
const keptOf = (
  reply: Message & { hops: number },
  trigger: Pick<Message, "from">,
  back: Back,
  space: string | undefined,
  held: { for?: string },
): Message & { hops: number } => {
  const { failed: _, stopped: __, silent: _____, text: ___, files: ____, ...word } = backOf(
    reply,
    trigger,
    back,
    space,
  );
  return { ...word, held };
};

/** What an answer handed back that waits on its asker is about: its answer, and where it was. */
async function heldOf(ctx: Context, asked: Approval) {
  const system = ctx.as();
  const messages = system.db.collection<Message & { hops: number }>("message");
  const reply = asked.reply ? await messages.findOne({ _id: asked.reply }) : null;
  const trigger = reply?.replyTo ? await messages.findOne({ _id: reply.replyTo }) : null;
  if (!reply || !trigger?.back) return undefined;
  return { reply, trigger, back: trigger.back };
}

/**
 * Its asker's answer to where an answer handed back goes: back where its
 * work was handed over from (`here`), as it would have gone; or to them
 * alone (`me`), in a conversation of its own in their Personal space, with a
 * word there that it went to them, so whoever waits on it goes on.
 */
export async function handBack(ctx: Context, asked: Approval, to: "here" | "me"): Promise<void> {
  const held = await heldOf(ctx, asked);
  if (!held) return;
  const { reply, trigger, back } = held;
  const writer = ctx.as(grant("chat.hand-back"));
  if (to === "here") {
    const returned = (await placed(ctx, backOf(reply, trigger, back, reply.in)))!;
    const chat = await chatOfId(ctx.as().db, returned.thread);
    await deliver(writer, returned, async (tx) => {
      await tx.db.collection("message").insertOne(returned);
      await noted(tx, returned, chat);
    });
    return;
  }
  const { space } = await ctx.call<{ space: string }>("space.personal", {});
  const person = personOf(ctx.actor)!;
  const from = await ctx.as().db.collection<Thread>("thread").findOne({ _id: reply.thread });
  const at = now();
  const mine = `${reply.turn}:mine`;
  const word = (await placed(ctx, keptOf(reply, trigger, back, reply.in, { for: person })))!;
  const chat = await chatOfId(ctx.as().db, word.thread);
  // The word goes back where its work was handed over from: whoever waits on it there goes on.
  await deliver(writer, word, async (tx) => {
    const message = {
      _id: `${mine}:answer`,
      thread: mine,
      in: space,
      from: reply.from,
      to: [person],
      text: reply.text ?? "",
      hops: 0,
      via: viaOf(reply, back, reply.in),
      at,
    };
    await tx.db.collection("thread").insertOne({
      _id: mine,
      title: from?.title ?? (reply.text ?? "").slice(0, 80),
      in: [space],
      at,
      ...startedWith(message),
    });
    await tx.db.collection("message").insertOne(message);
    await tx.db.collection("message").insertOne(word);
    await noted(tx, word, chat);
  });
}

/**
 * The step a turn was taking when it ended without committing it, as it showed
 * live: each call with what it returned, or that it never returned (its
 * messages unsent).
 */
const stepOf = (open: Live, run: string, space?: string) => ({
  _id: `${run}:${open.step}`,
  thread: open.thread,
  ...(space ? { in: space } : {}),
  from: open.agent,
  to: [],
  private: true,
  ...(open.text ? { text: open.text } : {}),
  toolCalls: open.calls.map(({ id, name, input, output }): Step => ({
    id,
    name,
    input: input ?? {},
    output: output ?? (name === SEND ? NOT_SENT : CUT_SHORT),
  })),
  turn: run,
  at: open.at,
});
