/**
 * `chat.stop`: stops agents' turns in a conversation, and what agents there
 * set going, in subthreads and other threads too; every agent's, or one's. A running turn stops
 * where it is and answers with what it had written; a waiting one stops
 * waiting and answers so ("(stopped)", `stopped: true`). Neither starts
 * anything new: nothing that comes back of what they sent goes back to them.
 * Whoever waited on them resumes. It answers how many it stopped, and which
 * runs, by id, as far as it knows them (a turn cancelled before it wrote
 * anything has none yet): other features stop what those runs started (a
 * computer's jobs) on its `action.completed`. Work a turn over already had left
 * going (a job) goes on, and says it ended in the chat, waking nobody (`stopped`,
 * on the thread: chat.turn reads it); with `agent`, what the others do goes on as it was.
 */
import { type Context, defineAction, people } from "../../../runtime/mod.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsOf, now, rosterOf } from "../lib/agents.ts";
import { stepsOf } from "../lib/awaits.ts";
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
 * Stops turns in `thread`, and the work agents set going from there: every turn waiting there
 * (every agent's, or `agent`'s), every one running, and what came of what they sent, wherever that
 * went (`sentOn`). Never other work in those threads: a person's subthread, or their next message
 * here, which is answered now.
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
  for (const run of new Set(parked.flatMap((m) => m.turn ? [m.turn] : []))) {
    await halt(ctx, run, { thread, agent: parked.find((m) => m.turn === run)!.from }, seen, done);
  }
  // Running: each cancelled where it is (chat.failed answers it with what it had written).
  const live = await ctx.db.collection<Live>("live").find({ thread, ...(agent ? { agent } : {}) });
  for (const l of live) await halt(ctx, l._id, l, seen, done);
  // And a turn of an agent here that's running but has written nothing yet.
  const busy = new Set(live.map((l) => l.agent));
  for (const name of agent ? [agent] : await workingIn(ctx, thread, live)) {
    if (busy.has(name)) continue;
    if (await ctx.cancel({ processor: "chat.turn", key: `${thread}:${name}` })) done.stopped++;
  }
  // What was ending meanwhile may have sent something on: until there's nothing more to stop.
  for (let before = -1; before < done.stopped;) {
    before = done.stopped;
    await sentOn(ctx, thread, agent, seen, done);
  }
  if (!agent) {
    await ctx.db.collection("thread").updateOne({ _id: thread }, { $set: { stopped: now() } });
  }
  return done;
}

/**
 * Stops what agents working in `thread` set going, though the turn that sent it may be over: the
 * turns their messages started, those that what came back of them woke, and so on, whether they
 * wait, run, or are queued behind another. Exactly those, by id.
 */
async function sentOn(
  ctx: Context,
  thread: string,
  agent: string | undefined,
  seen: Set<string>,
  done: Stopped,
) {
  const messages = ctx.db.collection<Message>("message");
  const met = new Set<string>();
  let sent = await messages.find({
    "home.thread": thread,
    mode: { $exists: true },
    ...(agent ? { from: agent } : {}),
  });
  while (sent.length) {
    const by = new Map(sent.map((m) => [m._id, m]));
    const replies = await messages.find({ replyTo: { $in: [...by.keys()] } });
    const runs = new Map([
      ...sent.flatMap((m) =>
        m.to.map((agent) =>
          [`${m._id}:${agent}`, { thread: m.subthread ?? m.thread, agent }] as const
        )
      ),
      ...replies.flatMap((m) => {
        const { from: agent, home } = by.get(m.replyTo!)!;
        return [[`${m._id}:${agent}:notified`, { thread: home!.thread, agent }] as const];
      }),
    ]);
    const written = await messages.find({ turn: { $in: [...runs.keys()] } });
    const over = new Set(written.map((m) => m._id));
    for (const [run, where] of runs) {
      if (!over.has(`${run}:reply`)) await halt(ctx, run, where, seen, done);
    }
    for (const id of by.keys()) met.add(id);
    sent = written.filter((m) => m.mode && m.home && !met.has(m._id));
  }
}

/**
 * Stops one run not over. Waiting, it answers "(stopped)" first (a reply that comes then goes back
 * to nobody), then is cancelled in case it just resumed; else it's cancelled where it runs, or
 * before its turn comes. Then it waits on nothing, and the questions its tools asked go from the
 * cards (a yes now would be new work).
 *
 * A running one's answer comes after its cancel, from chat.failed: what it had written is in its
 * owner's memory (`live`), and it may still be writing.
 */
async function halt(
  ctx: Context,
  run: string,
  /** Where it runs, as whom. */
  where: Pick<Turn, "thread" | "agent">,
  seen: Set<string>,
  done: Stopped,
) {
  if (seen.has(run)) return;
  const messages = ctx.db.collection<Message>("message");
  const mine = await messages.find({ turn: run }, { sort: { at: 1 } });
  if (mine.some((m) => m._id === `${run}:reply`)) return;
  const sent = mine.filter((m) => m.step !== undefined && m.home);
  const steps = stepsOf(mine);
  const home = sent[0]?.home;
  const waiting = steps.at(-1)?.awaits !== undefined && home;
  if (waiting) {
    const t = {
      ...where,
      trigger: home.trigger,
      hops: home.hops,
      ...(home.by ? { by: home.by } : {}),
    };
    try {
      await answer(ctx, t, run, "(stopped)", { stopped: true });
    } catch (error) {
      // Resumed and answered since it was read: it's over.
      if ((error as { code?: string }).code !== "duplicate_key") throw error;
      return;
    }
  }
  const key = `${where.thread}:${where.agent}`;
  const cancelled = await ctx.cancel({ processor: "chat.turn", key, event: run });
  if (!cancelled && !waiting) return;
  seen.add(run);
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
