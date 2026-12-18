/**
 * `chat.stop`: stops agents' turns in a conversation, and what those turns
 * started in subthreads and other threads; every agent's, or one's. A running turn stops
 * where it is and answers with what it had written; a waiting one stops
 * waiting and answers so ("(stopped)", `stopped: true`). Neither starts
 * anything new: nothing that comes back of what they sent goes back to them.
 * Whoever waited on them resumes. It answers how many it stopped, and which
 * runs, by id, as far as it knows them (a turn cancelled before it wrote
 * anything has none yet): other features stop what those runs started (a
 * computer's jobs) on its `action.completed`.
 */
import { type Context, defineAction, people } from "../../../runtime/mod.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsNamed, agentsOf, rosterOf } from "../lib/agents.ts";
import { answer } from "../lib/delivery.ts";
import type { Turn } from "../lib/types.ts";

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
    return await stop(ctx.as(), input.thread, input.agent);
  },
});

/** What a stop did: how many turns it stopped, and the runs it knows by id. */
type Stopped = { stopped: number; runs: string[] };

/**
 * Stops turns in `thread` and what they started: every turn waiting there (every agent's, or
 * `agent`'s), then every one running; and what each started through what it sent, wherever that
 * went: exactly the turns its messages started that haven't answered, never other work in those
 * threads (a person's subthread, another agent's turn, a finished turn's).
 */
async function stop(ctx: Context, thread: string, agent: string | undefined): Promise<Stopped> {
  const messages = ctx.db.collection<Message>("message");
  const done: Stopped = { stopped: 0, runs: [] };
  const seen = new Set<string>();
  // Waiting: a step that parked, of a turn not over (its replies may all be in, its resume on its
  // way: it's stopped all the same, and the resume finds it over).
  const parked = await messages.find({
    thread,
    awaits: { $exists: true },
    ...(agent ? { from: agent } : {}),
  });
  const runs = [...new Set(parked.flatMap((m) => m.turn ? [m.turn] : []))];
  const over = new Set(
    runs.length
      ? (await messages.find({ _id: { $in: runs.map((run) => `${run}:reply`) } }))
        .map((m) => m._id)
      : [],
  );
  for (const run of runs) {
    if (!over.has(`${run}:reply`)) await halt(ctx, run, undefined, seen, done);
  }
  // Running: each cancelled where it is (chat.failed answers it with what it had written).
  const live = await ctx.db.collection<Live>("live").find({ thread, ...(agent ? { agent } : {}) });
  for (const l of live) await halt(ctx, l._id, undefined, seen, done);
  // And a turn of an agent here that's running but has written nothing yet.
  const busy = new Set(live.map((l) => l.agent));
  for (const name of agent ? [agent] : await workingIn(ctx, thread, live)) {
    if (busy.has(name)) continue;
    if (await ctx.cancel({ processor: "chat.turn", key: `${thread}:${name}` })) done.stopped++;
  }
  return done;
}

/**
 * Stops one run not over, with what it started. Waiting, it answers "(stopped)" first (a reply
 * that comes then goes back to nobody), then is cancelled in case it just resumed; else it's
 * cancelled where it runs, or, queued, answered ahead of it. Then it waits on nothing, the
 * questions its tools asked go from the cards (a yes now would be new work), and the turns its
 * messages started stop too: each exactly (`<message>:<agent>`), where it runs.
 *
 * A running one's answer comes after its cancel, from chat.failed: what it had written is in its
 * owner's memory (`live`), and it may still be writing. A reply to what it sent in notify mode
 * that lands in between wakes its agent once, as a reply to a run not over does: a known limit
 * (stopping again stops that turn), not worth a stop marker every reply reads.
 */
async function halt(
  ctx: Context,
  run: string,
  /** What it is, when what started it says: a turn's own messages say it otherwise. */
  given: Turn | undefined,
  seen: Set<string>,
  done: Stopped,
) {
  if (seen.has(run)) return;
  seen.add(run);
  const messages = ctx.db.collection<Message>("message");
  const mine = await messages.find({ turn: run }, { sort: { at: 1 } });
  if (mine.some((m) => m._id === `${run}:reply`)) return;
  const sent = mine.filter((m) => m.step !== undefined && m.home);
  const steps = mine.filter((m) => m.toolCalls !== undefined);
  const home = sent[0]?.home;
  const t: Turn | undefined = given ?? (home && steps[0]
    ? {
      agent: steps[0].from,
      thread: home.thread,
      trigger: home.trigger,
      hops: home.hops,
      turn: run,
      ...(home.by ? { by: home.by } : {}),
    }
    : undefined);
  const key = (t: Pick<Turn, "thread" | "agent">) => `${t.thread}:${t.agent}`;
  const waiting = steps.at(-1)?.awaits !== undefined;
  if (waiting && t) {
    await answer(ctx, t, run, "(stopped)", { stopped: true });
    await ctx.cancel({ processor: "chat.turn", key: key(t), event: run });
  } else {
    const where = t ?? (await ctx.db.collection<Live>("live").findOne({ _id: run }));
    const cancelled = where
      ? await ctx.cancel({ processor: "chat.turn", key: key(where), event: run })
      : false;
    if (!cancelled) {
      if (!t || await messages.findOne({ _id: `${run}:reply` })) return;
      await answer(ctx, t, run, "(stopped)", { stopped: true });
    }
  }
  done.stopped++;
  done.runs.push(run);
  for (const step of steps) {
    if (step.awaits?.length) {
      await messages.updateOne({ _id: step._id }, { $set: { awaits: [] } });
    }
  }
  if (sent.length) {
    await ctx.as().db.collection("approval").deleteMany({
      question: { $in: sent.map((m) => m._id) },
      status: "pending",
    });
  }
  for (const m of sent) {
    const agents = await agentsNamed(ctx, m.to);
    for (const name of m.to) {
      if (!agents[name]) continue;
      const child = {
        agent: name,
        thread: m.subthread ?? m.thread,
        trigger: m._id,
        hops: m.hops ?? 0,
      };
      await halt(ctx, `${m._id}:${name}`, child, seen, done);
    }
  }
}

/** Agents that may have a turn running in `thread`: its own, its space's, the app's, any writing. */
async function workingIn(ctx: Context, thread: string, live: Live[]): Promise<string[]> {
  const doc = await ctx.db.collection<Thread>("thread").findOne({ _id: thread });
  return [
    ...new Set([
      ...Object.keys(agentsOf(ctx)),
      ...doc?.agents ?? [],
      ...(await rosterOf(ctx, doc?.in)).here,
      ...live.map((l) => l.agent),
    ]),
  ];
}
