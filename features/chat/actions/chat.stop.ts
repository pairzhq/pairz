/**
 * `chat.stop`: stops agents' turns in a conversation, and what those turns
 * started in subthreads and other threads; every agent's, or one's. A running turn stops
 * where it is and answers with what it had written; a waiting one stops
 * waiting and answers so. Neither starts a new turn; whoever waited on them
 * resumes.
 */
import { type Context, defineAction, people } from "../../../runtime/mod.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Call } from "../collections/call.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsOf, NO_ANSWER, rosterOf } from "../lib/agents.ts";
import { answer } from "../lib/delivery.ts";

export default defineAction({
  description: "Stops agents' turns in a conversation (and its subthreads)",
  allow: people,
  run: async (ctx, input: { thread: string; agent?: string }) => {
    // Someone stops only the conversations they reach (with the access feature).
    if (ctx.actor && !await ctx.db.collection("thread").findOne({ _id: input.thread })) {
      throw Object.assign(new Error(`No conversation "${input.thread}" to stop.`), {
        code: "forbidden",
      });
    }
    return { stopped: await stop(ctx.as(), input.thread, input.agent) };
  },
});

/**
 * Stops turns in `thread` and what they started: how many stopped. What a turn started is its
 * calls (`call`: the turn that sent each message, and where): those of a turn not yet over (no
 * `<run>:reply`) stop with it, wherever they went (a subthread, a new thread, another space).
 * Any other subthread (one a person opened, one a finished turn asked in) has turns of its own,
 * and they go on.
 */
async function stop(
  ctx: Context,
  thread: string,
  agent: string | undefined,
  seen = new Set<string>(),
): Promise<number> {
  if (seen.has(thread)) return 0;
  seen.add(thread);
  // What its turns started, read before anything stops (a stopped turn answers, and is then over).
  const calls = await ctx.db.collection<Call>("call").find({
    thread,
    ...(agent ? { agent } : {}),
  });
  const replied = new Set(
    (await ctx.db.collection<Message>("message").find({
      _id: { $in: calls.map((c) => `${c.turn}:reply`) },
    })).map((m) => m._id),
  );
  const theirs = calls.filter((c) => !replied.has(`${c.turn}:reply`));
  const sent = theirs.length
    ? await ctx.db.collection<Message>("message").find({
      _id: { $in: theirs.filter((c) => c.kind !== "job").map((c) => c._id) },
    })
    : [];
  const below = [
    ...new Set(
      sent.map((m) => m.subthread ?? (m.thread !== thread ? m.thread : "")).filter(Boolean),
    ),
  ];
  let stopped = 0;
  // Parked turns first (an await call still owed): once they answer, no reply from below resumes
  // them.
  const parked = new Map(
    theirs.filter((c) => c.mode === "await" && c.pending.length > 0).map((c) => [c.turn, c]),
  );
  for (const [run, c] of parked) {
    const t = { agent: c.agent, thread: c.thread, trigger: c.trigger, hops: c.hops, turn: run };
    await answer(ctx, { ...t, ...(c.by ? { by: c.by } : {}) }, run, "(stopped)", { stopped: true });
    stopped++;
  }
  for (const name of agent ? [agent] : await workingIn(ctx, thread)) {
    if (await ctx.cancel({ processor: "chat.turn", key: `${thread}:${name}` })) stopped++;
  }
  // What their tools asked a person goes from the cards, unanswered: a yes now would be new work
  // (a turn of its own, running what was asked), and a "no" said for them would be too.
  const asked = theirs.filter((c) => c.kind === "ask" && c.pending.length > 0).map((c) => c._id);
  if (asked.length) {
    await ctx.as().db.collection("approval").deleteMany({
      question: { $in: asked },
      status: "pending",
    });
  }
  // Their calls are over: nobody is owed a reply, and none wakes anyone. A job's, still running,
  // is cancelled: its job stops with it (the computers feature's `computers.job-cancelled`).
  for (const c of theirs) {
    const job = c.kind === "job" && c.pending.length > 0;
    await ctx.db.collection("call").updateOne(
      { _id: c._id },
      { $set: { pending: [], silent: true, ...(job ? { outcome: "cancelled" } : {}) } },
      NO_ANSWER,
    );
  }
  // What they asked in subthreads, and started apart from here (in another space too), stops too.
  for (const to of below) stopped += await stop(ctx, to, undefined, seen);
  return stopped;
}

/**
 * Whether what `sent` (`<run>:<step>:<call>`) belongs to a turn not yet over:
 * a turn's own message, one with no answer yet (`<run>:reply`). With `agent`,
 * only that agent's turn.
 */
async function runningOf(ctx: Context, sent: string, agent?: string): Promise<boolean> {
  const parts = sent.split(":");
  if (parts.length < 3) return false;
  const run = parts.slice(0, -2).join(":");
  const messages = ctx.db.collection<Message>("message");
  const [step, reply] = await Promise.all([
    messages.findOne({ turn: run }),
    messages.findOne({ _id: `${run}:reply` }),
  ]);
  return !!step && !reply && (!agent || step.from === agent);
}

/** Agents that may have a turn running in `thread`: its own, its space's, the app's, any writing. */
async function workingIn(ctx: Context, thread: string): Promise<string[]> {
  const [doc, live] = await Promise.all([
    ctx.db.collection<Thread>("thread").findOne({ _id: thread }),
    ctx.db.collection<Live>("live").find({ thread }),
  ]);
  return [
    ...new Set([
      ...Object.keys(agentsOf(ctx)),
      ...doc?.agents ?? [],
      ...(await rosterOf(ctx, doc?.in)).here,
      ...live.map((l) => l.agent),
    ]),
  ];
}
