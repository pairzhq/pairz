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
import { awaitOf, checkOff, type Home, owedOf } from "./awaits.ts";
import { originOf } from "./origin.ts";
import { limitReached } from "./send.ts";
import { chatOf, chatOfId } from "./chat-of.ts";
import { noted, startedWith } from "./summary.ts";
import { beyond } from "../../spaces/contract.ts";
import { DELEGATED, type Step, type Told, type Turn } from "./types.ts";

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
  | { start: { thread: string; agent: string; trigger: string; hops: number }; quiet?: number }
  | { back: ReturnType<typeof replied> };

/**
 * Writes a message (`write`, the writer's own writes) and delivers it, in one commit: what it
 * does to agents goes in with it, so no Processor runs for it. Every writer of a message to
 * someone calls it: people's and contacts' `chat.send` (routines', WhatsApp's and voice's go
 * through it, and an answer to a card), a run's `chat.post`, an agent's answer, a hand-back.
 *
 * - **A reply to what a run sent with a mode** (found by `replyTo`) goes back to that run,
 *   whoever wrote it and wherever (`chat.replied`, as the system): in `await` mode it checks
 *   its entry off the step that sent it, and the run resumes once nothing is left
 *   (lib/awaits.ts); in `notify` mode it wakes the run's agent at home (a notification: its run
 *   answers nobody, and doesn't run if a run of that agent there already read the reply:
 *   chat.turn's take-in rule). A person's reply that wakes it is a turn of its own, answered as
 *   theirs. Nothing goes back to a stopped run, but a person's message is still a turn of its
 *   own.
 * - **Anything else** starts a turn for each agent it's to, in its thread (or the subthread hanging
 *   from it): `<message>:<agent>`, or, sent with `quiet`, once its sender has been quiet that long
 *   (`chat.quiet`). An agent doesn't start itself where it is; in a subthread, or handed between
 *   spaces, it's other work (`apart`). A stopped answer starts nothing. People get no turns. Nor
 *   does a step, a message to nobody, one with no hops (an imported conversation) or the system's
 *   (a job's end wakes its agent itself: `chat.notice`).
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
): Promise<R> {
  const done = await doneBy(ctx, m);
  let missed: ReturnType<typeof replied> | undefined;
  const result = await ctx.transaction(async (tx) => {
    const written = await write(tx);
    for (const d of done) {
      if ("back" in d) {
        // As the system, for whom the run worked: only it may say whom a run works for.
        const { missed: miss } = await tx.call<{ missed?: true }>("chat.replied", d.back);
        if (miss) missed = d.back;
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
  if (missed?.step && missed.entry) {
    await checkOff(ctx.as(), missed.step, [missed.entry], missed.home);
  }
  return result;
}

/** What writing `m` does to each agent it's to, read before its commit. */
async function doneBy(ctx: Context, m: Delivered): Promise<Done[]> {
  // What people and agents say to someone, from now on.
  if (m.private || m.hops === undefined || m.from === "system" || !m.to.length) return [];
  const agents = await agentsNamed(ctx, m.to);
  const named = m.to.filter((name) => agents[name]);
  if (!named.length) return [];
  const system = ctx.as().db.collection<Message>("message");
  // What it replies to, sent by a run with a mode, to its agent: it goes back to that run.
  const sent = m.replyTo ? await system.findOne({ _id: m.replyTo }) : null;
  const owed = sent?.mode && sent.home && sent.turn && named.includes(sent.from)
    ? owedOf(sent, m)
    : undefined;
  const over = sent && owed ? await system.findOne({ _id: `${sent.turn}:reply` }) : null;
  const done: Done[] = [];
  const start = (agent: string) => {
    const where = m.subthread ?? m.thread;
    done.push({
      start: { thread: where, agent, trigger: m._id, hops: m.hops ?? 0 },
      ...(m.quiet ? { quiet: m.quiet } : {}),
    });
  };
  for (const name of named) {
    if (sent && owed && name === sent.from) {
      // Nothing goes back to a stopped run; a person's message is still a turn of its own.
      if (over?.stopped) {
        if (m.hops === 0) start(name);
      } else if (sent.mode === "await" || (!m.stopped && !limitReached(ctx, m.hops ?? 0))) {
        // A stopped answer still checks off what waits on it, but wakes nobody: its run was
        // stopped, and so was what it was asked. Nor does a reply past the hop limit: agents
        // would wake each other on forever.
        done.push({ back: replied(m, sent, owed) });
      }
      continue;
    }
    if (m.stopped || (name === m.from && !apart(m))) continue;
    // Word along the way from an agent a run of `name` waits on there: that run reads it as it
    // resumes, with the answer. A turn of its own would be another run, beside the one waiting.
    if (await awaiting(system, name, m)) continue;
    start(name);
  }
  return done;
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
 * Whether a message an agent sent itself starts a run of it: one handed to another space, or one
 * its run sent elsewhere than where it runs (a subthread: runs are by thread and agent). Where it
 * runs, it would only wait on itself.
 */
const apart = (m: Delivered) =>
  m.via?.kind === DELEGATED ||
  (m.home !== undefined && (m.subthread ?? m.thread) !== m.home.thread);

/** What goes back to the run that sent `sent`, of `m`, its reply that `owed` owed it. */
const replied = (m: Delivered, sent: Message, owed: string): {
  reply: string;
  hops: number;
  at: string;
  mode: "await" | "notify";
  agent: string;
  step?: string;
  entry?: string;
  home: Home;
} => ({
  reply: m._id,
  hops: m.hops ?? 0,
  at: m.at,
  mode: sent.mode === "await" ? "await" : "notify",
  agent: sent.from,
  ...(sent.mode === "await" ? { step: sent.step!, entry: awaitOf(sent._id, owed) } : {}),
  home: sent.home!,
});

/**
 * An agent's answer to what started its turn, addressed back to its sender:
 * to nobody when that was an agent's answer (no ping-pong), or when the turn
 * is a notification's (`Turn.notified`). A job's end is the exception: the
 * work was someone's, so its turn answers what the run that started the job
 * was asked, as that run did (`askedOf`). A turn that failed or was stopped
 * answers too, so whoever waits on it resumes; a stopped one starts nothing
 * new. One that ended with no words answers so (`silent`): whoever asked is
 * told, once, and a turn that owes nobody an answer just ends (kept private,
 * for its agent's next turns). It keeps the step it was taking (`taking`, as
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
    /** The replies to it the turn read, when this is the first message it writes. */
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
  const [started, thread] = await Promise.all([
    messages.findOne({ _id: t.trigger }),
    known ?? ctx.db.collection<Thread>("thread").findOne({ _id: t.thread }),
  ]);
  // Woken by a job's end: the work was for whoever the run that started the job answered, and
  // this answers them, as that run did (to them, back where it was handed from, or to nobody).
  // They have an answer already, so one with no words is for nobody.
  const jobFor = silent ? null : await askedOf(ctx, started);
  const trigger = jobFor ?? started;
  // A turn ending this way may have been taking a step: it's kept.
  const open = (how.failed || how.stopped) && taking?.calls.length && taking.step !== undefined
    ? taking
    : undefined;
  const back = trigger?.back && trigger.expectReply !== false ? trigger.back : undefined;
  // An answer goes back to who asked, whether they wait for it or not: one that didn't wait
  // gets a new turn with it. An agent's answer that started this turn gets none back, so two
  // agents can't answer each other's answers forever; nor does a notification (what an agent's
  // run sent came back), which was no one's question.
  const echo = (!!t.notified && !jobFor) || (trigger?.replyTo !== undefined &&
    !!(await agentsNamed(ctx, [trigger.from]))[trigger.from]);
  // To itself, when its own run sent it this from elsewhere (with a mode): that run waits on it.
  const to = trigger && !trigger.back && !echo && (trigger.from !== t.agent || trigger.mode)
    ? [trigger.from]
    : [];
  const reply = {
    _id: `${run}:reply`,
    thread: t.thread,
    ...(thread?.in ? { in: thread.in } : {}),
    from: t.agent,
    // Handed over from another space, it goes back there instead (below).
    to,
    text,
    // A job's: a reply to what the run that started it was asked, so whoever waits on that is
    // answered by it (`deliver`).
    replyTo: jobFor ? jobFor._id : t.trigger,
    hops: t.hops + 1,
    turn: run,
    ...(how.failed ? { failed: true } : {}),
    ...(how.stopped ? { stopped: true } : {}),
    ...(silent ? { silent, ...(to.length || back ? {} : { private: true }) } : {}),
    // What it was told this turn, when it's the turn's first message.
    ...(how.told?.length ? { told: how.told } : {}),
    // Its model's state (its thinking), for that model's next calls: private, like `told`.
    ...(how.state ? { state: how.state } : {}),
    // How far its turn had read this thread, and the replies to it it read.
    ...(how.knew ? { knew: how.knew } : {}),
    ...(how.took?.length ? { took: how.took } : {}),
    at: now(),
  };
  // Handed over from another space: the answer goes back there too, where its sender waits, when
  // everyone there could see all this work may read (from someone's own Personal space, they do).
  // Otherwise, whoever handed it over says where it goes (`asked`): back there, or to them alone.
  const wider = back ? await beyond(ctx, `thread:${back.thread}`) : undefined;
  const asker = wider ? personOf(ctx.actor) : undefined;
  const returned = back && !wider ? backOf(reply, trigger!, back, thread?.in) : undefined;
  // What it handed back without asking, which nobody can be asked about: a word that it didn't.
  const kept = back && wider && !asker ? keptOf(reply, trigger!, back, thread?.in, {}) : undefined;
  const asked = back && wider && asker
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
  const there = returned ?? kept;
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
    if (open) await tx.db.collection("message").insertOne(stepOf(open, run, thread?.in));
    await tx.db.collection("message").insertOne(reply);
    await noted(tx, reply, chat);
    if (there) {
      await tx.db.collection("message").insertOne(there);
      await noted(tx, there, home);
    }
    if (asked) await tx.db.collection("approval").insertOne(asked);
  });
  // Ended without finishing: what its tools asked people waits on nothing now (as Stop's halt).
  if (how.failed || how.stopped) await unasked(ctx, run);
};

/**
 * What the work a notification's turn was woken for was asked, when that work was someone's: the
 * message its run answered, as its answer says (`<run>:reply`'s `replyTo`). The run is the one a
 * job's notice (chat.notice's) says started the job, or the one that sent what a later answer
 * replies to. Such a turn's answer replies to that too, so a chain of them answers the first ask.
 * An agent is answered once, though: what comes back of what a run went on without (`notify`)
 * is its agent's to act on, where it worked, and only a person who asked reads what it says of it.
 * None for a person's reply (theirs to be answered), for a run with no answer yet, or one that was
 * stopped. As the system: only it may say whom a run works for.
 */
async function askedOf(ctx: Context, started: Message | null): Promise<Message | null> {
  const { asked, over } = await askOf(ctx, started);
  return over ? null : asked;
}

/**
 * Whether the notification `trigger` came back of work an agent asked for and has its answer to:
 * it reads nothing of what the turn it wakes says.
 */
export async function askedOver(ctx: Context, trigger: string): Promise<boolean> {
  const started = await ctx.as().db.collection<Message>("message").findOne({ _id: trigger });
  return (await askOf(ctx, started)).over;
}

/** As `askedOf` says: what that work was asked, and whether its asker was an agent, now answered. */
async function askOf(
  ctx: Context,
  started: Message | null,
): Promise<{ asked: Message | null; over: boolean }> {
  const none = { asked: null, over: false };
  if (!started || (!started.hops && started.from !== "system")) return none;
  const { answer: done, waited } = await workOf(ctx, started);
  if (!done?.replyTo || done.stopped) return none;
  const asked = await ctx.as().db.collection<Message>("message").findOne({ _id: done.replyTo });
  // A notice (answered before notices said whose work they were) is nobody's question.
  if (!asked || asked.from === "system") return none;
  return { asked, over: !waited && !!asked.hops };
}

/**
 * The work `started` came back from: its run's answer, if it's over, and whether what came back
 * was waited on: a job's end, or a later answer to what the run sent in `await` mode.
 */
async function workOf(
  ctx: Context,
  started: Message,
): Promise<{ answer: Message | null; waited: boolean }> {
  const messages = ctx.as().db.collection<Message>("message");
  const job = started.from === "system";
  const ask = !job && started.replyTo ? await messages.findOne({ _id: started.replyTo }) : null;
  const run = job ? started.run : ask?.mode ? ask.turn : undefined;
  return {
    answer: run ? await messages.findOne({ _id: `${run}:reply` }) : null,
    waited: job || ask?.mode === "await",
  };
}

/**
 * Whether what agents had going was stopped (`chat.stop`) since the run whose work the
 * notification `trigger` is was over: where that run worked, or any run it worked for, up to a
 * person's message. Then it's said, and wakes nobody.
 */
export async function stoppedSince(ctx: Context, trigger: string): Promise<boolean> {
  const { db } = ctx.as();
  const messages = db.collection<Message>("message");
  const started = await messages.findOne({ _id: trigger });
  const over = started && (await workOf(ctx, started)).answer;
  if (!over) return false;
  let from: { thread: string; trigger?: string } | undefined = {
    thread: over.thread,
    trigger: over.replyTo,
  };
  while (from) {
    const thread = await db.collection<Thread>("thread").findOne({ _id: from.thread });
    if (thread?.stopped && thread.stopped >= over.at) return true;
    from = from.trigger ? (await messages.findOne({ _id: from.trigger }))?.home : undefined;
  }
  return false;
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
    space ? `?in=${encodeURIComponent(space)}` : ""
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
    ...(back.in ? { in: back.in } : {}),
    to: [trigger.from],
    via: viaOf(reply, back, space),
  };
};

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
    const returned = backOf(reply, trigger, back, reply.in);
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
  const word = keptOf(reply, trigger, back, reply.in, { for: person });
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
      in: space,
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
