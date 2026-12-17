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
import { agentsNamed, agentsOf, NO_ANSWER, rosterOf } from "../lib/agents.ts";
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
 * Stops turns in `thread` and what they started: how many stopped. Every turn running there
 * (every agent's, or `agent`'s) stops; so does what an unfinished one (no `<run>:reply`) started
 * through its calls, wherever that went: exactly the turns its messages started and still owe it
 * an answer, never other work in those threads (a person's subthread, another agent's turn, a
 * finished turn's).
 */
async function stop(ctx: Context, thread: string, agent: string | undefined): Promise<number> {
  const calls = await ctx.db.collection<Call>("call").find({
    thread,
    ...(agent ? { agent } : {}),
  });
  const seen = new Set<string>();
  let stopped = await end(ctx, await unfinished(ctx, calls), seen);
  for (const name of agent ? [agent] : await workingIn(ctx, thread)) {
    if (await ctx.cancel({ processor: "chat.turn", key: `${thread}:${name}` })) stopped++;
  }
  return stopped;
}

/** The calls of turns not yet over (no `<run>:reply`). */
async function unfinished(ctx: Context, calls: Call[]): Promise<Call[]> {
  if (!calls.length) return [];
  const replied = new Set(
    (await ctx.db.collection<Message>("message").find({
      _id: { $in: [...new Set(calls.map((c) => `${c.turn}:reply`))] },
    })).map((m) => m._id),
  );
  return calls.filter((c) => !replied.has(`${c.turn}:reply`));
}

/**
 * Ends unfinished turns' calls, then the turns they started that still owe an answer. Silenced
 * first, before anything answers or is cancelled: a reply arriving meanwhile then settles
 * nothing, and wakes nobody (delivery and chat.call skip silent calls).
 */
async function end(ctx: Context, theirs: Call[], seen: Set<string>): Promise<number> {
  if (!theirs.length) return 0;
  let stopped = 0;
  for (const c of theirs) {
    const job = c.kind === "job" && c.pending.length > 0;
    await ctx.db.collection("call").updateOne(
      { _id: c._id },
      { $set: { pending: [], silent: true, ...(job ? { outcome: "cancelled" } : {}) } },
      NO_ANSWER,
    );
  }
  // Parked turns answer "(stopped)": a resume that slipped through finds that answer and does
  // nothing (chat.turn). Parked counts even when the last reply already emptied `pending`: that
  // reply's wake may still be on its way, and the silence set above now stops it, so the turn
  // would otherwise be left neither stopped nor resumed. A turn already resumed and running is
  // cancelled after this; its answer is then this one.
  const parked = new Map(
    theirs.filter((c) => c.mode === "await" && (c.pending.length > 0 || c.parked)).map((
      c,
    ) => [c.turn, c]),
  );
  for (const [run, c] of parked) {
    if (await ctx.db.collection<Message>("message").findOne({ _id: `${run}:reply` })) continue;
    const t = { agent: c.agent, thread: c.thread, trigger: c.trigger, hops: c.hops, turn: run };
    await answer(ctx, { ...t, ...(c.by ? { by: c.by } : {}) }, run, "(stopped)", { stopped: true });
    stopped++;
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
  // The turns their messages started, still owed: each one exactly (`<message>:<agent>`), where
  // it runs, and what it started in turn. A queued one is answered "(stopped)" ahead of it.
  const owing = theirs.filter((c) => c.kind !== "job" && c.kind !== "ask" && c.pending.length);
  const sent = owing.length
    ? await ctx.db.collection<Message>("message").find({ _id: { $in: owing.map((c) => c._id) } })
    : [];
  for (const m of sent) {
    const c = owing.find((o) => o._id === m._id)!;
    const agents = await agentsNamed(ctx, c.pending);
    const where = m.subthread ?? m.thread;
    for (const name of c.pending) {
      if (!agents[name]) continue;
      const run = `${m._id}:${name}`;
      if (seen.has(run)) continue;
      seen.add(run);
      const messages = ctx.db.collection<Message>("message");
      if (await messages.findOne({ _id: `${run}:reply` })) continue;
      const below = await ctx.db.collection<Call>("call").find({ turn: run });
      stopped += await end(ctx, below, seen);
      // Cancelled even when ending its calls just answered it: it may have resumed and be running.
      if (await ctx.cancel({ processor: "chat.turn", key: `${where}:${name}`, event: run })) {
        stopped++;
        continue;
      }
      if (await messages.findOne({ _id: `${run}:reply` })) continue;
      const t = { agent: name, thread: where, trigger: m._id, hops: m.hops ?? 0 };
      await answer(ctx, t, run, "(stopped)", { stopped: true });
      stopped++;
    }
  }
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
