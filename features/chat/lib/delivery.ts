/**
 * Agents' answers: to what started their turn, back where work handed over came from, and what a
 * turn that ended without finishing leaves. What a message starts is `chat.reply`'s.
 */
import { type Context, grant, personOf } from "../../../runtime/mod.ts";
import type { LlmState } from "../../models/contract.ts";
import type { Approval } from "../collections/approval.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsNamed, NO_ANSWER, now, SEND } from "./agents.ts";
import { originOf } from "./origin.ts";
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
 * The timer a sender's quiet window is (`chat.send`'s `quiet`, see `chat.reply`): each of their
 * messages sets it again, and nobody else's does.
 */
export const quietId = (thread: string, sender: string, agent: string) =>
  `quiet:${thread}:${sender}:${agent}`;

/**
 * An agent's answer to what started its turn, addressed back to its sender:
 * to nobody when that was an agent's answer (no ping-pong), or when the turn
 * is a notification's (`Turn.notified`). A turn that failed or was stopped
 * answers too, so whoever waits on it resumes; a stopped one starts nothing
 * new. It keeps the step it was taking (`taking`, as its live document showed
 * it): what each call returned, or that it never did, for people and for its
 * later turns to see.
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
    /** Its run called tools before this answer: done through them, it may say nothing. */
    acted?: boolean;
    /** The step it was taking, failed or stopped, as it showed live. */
    taking?: Live;
  } = {},
  /** The turn's thread, when it has it already. */
  known?: Pick<Thread, "in" | "about" | "parent" | "fork">,
  /** The chat the turn's thread belongs to, when the turn worked it out already (`chatOf`). */
  knownChat?: string,
) => {
  // An answer says something: one with nothing in it (its model wrote nothing) is a failure,
  // said. Not after tools: a turn that did its work through them may end without a word (a call
  // hung up, a message sent), and calling it failed would have it tried, and its tools run, again.
  const { acted, taking, ...given } = how;
  how = given;
  if (!text.trim() && !how.failed && !how.stopped && !acted) {
    const { state: _, ...rest } = how;
    text = `${t.agent} failed: ${NOTHING}`;
    how = { ...rest, failed: true };
  }
  const messages = ctx.db.collection<Message>("message");
  const [trigger, thread] = await Promise.all([
    messages.findOne({ _id: t.trigger }),
    known ?? ctx.db.collection<Thread>("thread").findOne({ _id: t.thread }),
  ]);
  // A turn ending this way may have been taking a step: it's kept.
  const open = (how.failed || how.stopped) && taking?.calls.length && taking.step !== undefined
    ? taking
    : undefined;
  const back = trigger?.back && trigger.expectReply !== false ? trigger.back : undefined;
  // An answer goes back to who asked, whether they wait for it or not: one that didn't wait
  // gets a new turn with it. An agent's answer that started this turn gets none back, so two
  // agents can't answer each other's answers forever; nor does a notification (what an agent's
  // run sent came back), which was no one's question.
  const echo = !!t.notified || (trigger?.replyTo !== undefined &&
    !!(await agentsNamed(ctx, [trigger.from]))[trigger.from]);
  const reply = {
    _id: `${run}:reply`,
    thread: t.thread,
    ...(thread?.in ? { in: thread.in } : {}),
    from: t.agent,
    // Handed over from another space, it goes back there instead (below).
    to: trigger && !trigger.back && !echo && trigger.from !== t.agent ? [trigger.from] : [],
    text,
    replyTo: t.trigger,
    hops: t.hops + 1,
    turn: run,
    ...(how.failed ? { failed: true } : {}),
    ...(how.stopped ? { stopped: true } : {}),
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
  await writer.transaction(async (tx) => {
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
};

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
  const { failed: _, stopped: __, text: ___, files: ____, ...word } = backOf(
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
    await writer.transaction(async (tx) => {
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
  await writer.transaction(async (tx) => {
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
