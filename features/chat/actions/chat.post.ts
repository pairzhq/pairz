/**
 * `chat.post`: what an agent's run sends: a `send_message` call's message
 * (to agents or people; here, in a subthread, in the thread a subthread hangs
 * from, in a new thread, in another chat or space), or a question one of its
 * tools asks its person (`question`, naming the call that asks: `again`). It
 * checks the call, the hop limit too (the one place it's checked: past it,
 * nothing goes to an agent, and the agent is told) and that it doesn't ask
 * back whoever asked for its work (`askersOf`), and writes the message,
 * its run's (`turn`), with the turns it starts (lib/delivery.ts `deliver`);
 * sent with a mode, with how what comes back goes (`mode`, `step`, `home`,
 * whom the run works for as its actor says), which a reply takes from
 * there. It answers at once: what the agent reads ("Sent…", or why not),
 * and the replies the sending step waits for (`awaits`) or its run is owed
 * (`owed`), which the step keeps as it commits.
 *
 * Its id is the call's (`call`; a question, `<again>:question`): a retried
 * step sends nothing twice, and finds what it sent. Internal and unrecorded:
 * the call that sends is on the record (`chat.tool`), as its agent.
 */
import { type Context, defineAction, grant } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { agentsNamed, now, peopleIn, teamOf } from "../lib/agents.ts";
import { awaitOf } from "../lib/awaits.ts";
import { askersOf, deliver } from "../lib/delivery.ts";
import { workingFor } from "../lib/origin.ts";
import { limitReached, prepare, type Send } from "../lib/send.ts";
import type { Refused } from "../lib/share.ts";
import { noted, revived, startedWith } from "../lib/summary.ts";
import type { Integer, Turn } from "../lib/types.ts";

// What a run sends with. Its comments are `//`: a doc comment would be a description its schema
// never had.
type Post = {
  // The run, and the step it sends from.
  run: string;
  step: string;
  agent: string;
  // The run's home: its thread (in space `in`), what it answers, its hops.
  thread: string;
  in?: string;
  trigger: string;
  hops: Integer;
  // The chat its thread belongs to (lib/chat-of.ts): what it says there brings it back.
  chat: string;
  // A `send_message` call's input, and the call (the message's id).
  message?: Record<string, unknown>;
  call?: string;
  // Or a question a tool asks, and the call that asks (`<again>:question` is its id): once it's
  // answered, the call runs again.
  question?: { to: string; text: string };
  again?: string;
  // Where its person said yes to this call going, beyond what the work's bound shows.
  approved?: string[];
};

/** What the run reads of a send, and what its step keeps. */
export type Posted = {
  output: string;
  /** The message, when it was sent. */
  message?: string;
  /** The question, when one was asked: the call that asked runs again once it's answered. */
  asked?: string;
  /** The replies its step waits for (lib/awaits.ts). */
  awaits?: string[];
  /** The replies its run is owed, and goes on without until it's done. */
  owed?: string[];
  /** Not sent: where it would go, which its person says yes to first (lib/share.ts). */
  share?: Refused;
};

export default defineAction({
  record: false,
  run: async (ctx, input: Post): Promise<Posted> => {
    const t: Turn = {
      thread: input.thread,
      agent: input.agent,
      trigger: input.trigger,
      hops: input.hops,
    };
    const sent = input.question
      ? asked(t, `${input.again}:question`, input.question, input.in)
      : await prepare(
        ctx,
        t,
        input.step,
        input.call!,
        input.message ?? {},
        () => teamOf(ctx, input.in),
        () => known(ctx, t),
        input.in,
        input.approved ?? [],
        limitReached(ctx, t.hops + 1),
        input.chat,
      );
    if (!sent.message) return { output: sent.output, ...(sent.share ? { share: sent.share } : {}) };
    // Whom the run works for, as its agent's actor says: what comes back works for them again.
    const by = workingFor(ctx.actor);
    const message = {
      ...sent.message,
      turn: input.run,
      // To itself elsewhere: where this run is, so the other run reads whose it is.
      ...(sent.message.to.includes(input.agent) ? { sentFrom: input.thread } : {}),
      ...(sent.mode
        ? {
          mode: sent.mode,
          step: input.step,
          home: {
            thread: input.thread,
            trigger: input.trigger,
            hops: input.hops,
            ...(by ? { by } : {}),
          },
        }
        : {}),
    };
    const askers = await askersOf(ctx, message);
    const back = [...askers].flatMap(([name, heard]) => heard ? [] : [name]);
    if (back.length) return { output: askedBack(back) };
    // Whose answer it's owed: a person's is a turn of its own, and word to its askers asks nothing.
    const agents = message.mode === "notify" ? await agentsNamed(ctx, message.to) : {};
    const owing = message.to.filter((name) => agents[name] && !askers.has(name));
    try {
      await written(ctx, sent, message, input.thread, input.chat);
    } catch (error) {
      if ((error as { code?: string }).code !== "duplicate_key") throw error;
      // Sent already, by an attempt of this step before this one: what it sent stands.
      const was = await ctx.as().db.collection<Message>("message").findOne({ _id: message._id });
      if (!was) throw error;
      return posted(sent.output, was, !!input.question, owing);
    }
    return posted(sent.output, message, !!input.question, owing);
  },
});

/** What a message refused for going to those who asked for the work (`askersOf`) says. */
const askedBack = (names: string[]) =>
  `Not sent: ${names.join(" and ")} asked for this work, and what you say to them goes in your ` +
  "answer, which ends your turn: put your question there, and they'll come back to you with theirs.";

/**
 * What the run reads of a message it sent: the words, its id (a question's, as `asked`), and the
 * replies it waits for, or is owed (`owing`, whose).
 */
const posted = (
  output: string,
  m: Pick<Message, "_id" | "to" | "mode">,
  question: boolean,
  owing: string[],
): Posted => ({
  output,
  ...(question ? { asked: m._id } : { message: m._id }),
  ...(m.mode === "await" ? { awaits: m.to.map((to) => awaitOf(m._id, to)) } : {}),
  ...(owing.length ? { owed: owing.map((to) => awaitOf(m._id, to)) } : {}),
});

/** A question a tool asks: the agent's message to whom it asks, in its run's thread, waited for. */
const asked = (
  t: Turn,
  id: string,
  question: { to: string; text: string },
  where?: string,
): Send => ({
  output: "",
  mode: "await",
  message: {
    _id: id,
    thread: t.thread,
    ...(where ? { in: where } : {}),
    from: t.agent,
    to: [question.to],
    text: question.text,
    hops: t.hops + 1,
    at: now(),
  },
});

/** The people the agent has seen in its thread: whom it may message by name. */
async function known(ctx: Context, t: Turn): Promise<Set<string>> {
  const seen = await ctx.db.collection<Message>("message")
    .query<Message[]>("visible", { thread: t.thread, agent: t.agent });
  const named = await agentsNamed(ctx, seen.flatMap((m) => [m.from, ...m.to]));
  return new Set(peopleIn(seen, named));
}

/**
 * The message, with the thread it opens, or its chat's summary moved, and the turns it starts,
 * in one commit. Handed to another space, trusted code writes it: a grant of its own, on the
 * record, for whom the agent works, from where it works (the agent doesn't work there).
 */
async function written(
  ctx: Context,
  sent: Send,
  message: Message,
  thread: string,
  chat: string,
) {
  const writer = sent.across ? ctx.as(grant("chat.hand-over")) : ctx;
  await deliver(writer, message, async (tx) => {
    // A new thread starts with its message's summary; an existing one moves.
    if (sent.thread) {
      await tx.db.collection("thread").insertOne({ ...sent.thread, ...startedWith(message) });
      // A subthread's opening is said here, and moves no summary: it brings the chat back.
      if (message.thread === thread) await revived(tx, chat);
    } else await noted(tx, message, sent.chat ?? chat);
    await tx.db.collection("message").insertOne(message);
  });
}
