/**
 * `chat.stop`: stops agents' turns in a conversation, and what agents there
 * set going, in subthreads and other threads too; every agent's, or one's. A running turn stops
 * where it is and answers with what it had written; a waiting one stops
 * waiting and answers so ("(stopped)", `stopped: true`). Neither starts
 * anything new: nothing that comes back of what they sent goes back to them.
 * Whoever waited on them resumes. It answers how many it stopped, and which
 * runs, by id: other features stop what those runs started (a
 * computer's jobs) on its `action.completed`. Work a turn over already had left
 * going (a job) goes on, and says it ended in the chat, waking nobody (`stopped`,
 * on the thread: chat.turn reads it); with `agent`, what the others do goes on as it was.
 */
import { type Context, defineAction, people } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { now } from "../lib/agents.ts";
import { answer, tookBy } from "../lib/delivery.ts";
import { cameWith, type Turn } from "../lib/types.ts";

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

/** What a stop did: how many turns it stopped, and their runs, by id. */
type Stopped = { stopped: number; runs: string[] };

/** A turn there is to stop: its run's id, and where it works. */
type Alive = Turn & { run: string };

/**
 * Stops turns in `thread` (every agent's, or `agent`'s), running or waiting on a reply, and the work
 * agents set going from there, wherever it went (`ledTo`), queued behind another too. Never other
 * work in those threads: a person's subthread, or their next message here, which is answered now.
 *
 * It goes through what there is to stop alone, never through what was said: what runs or is queued,
 * as the owner holds it, and what waits on a reply where that work went.
 */
async function stop(ctx: Context, thread: string, agent: string | undefined): Promise<Stopped> {
  // Said first: what comes back from now on of what goes on (a job) wakes nobody.
  if (!agent) {
    await ctx.db.collection("thread").updateOne({ _id: thread }, { $set: { stopped: now() } });
  }
  const done: Stopped = { stopped: 0, runs: [] };
  const seen = new Set<string>();
  const here = (t: Turn) => t.thread === thread && (!agent || t.agent === agent);
  const { running } = await held(ctx);
  for (const t of [...await parked(ctx, [thread]), ...running].filter(here)) {
    await halt(ctx, t.run, t, seen, done);
  }
  // What was ending meanwhile may have sent something on: until there's nothing more to stop.
  const known = new Map<string, boolean>();
  for (let before = -1; before < done.stopped;) {
    before = done.stopped;
    const { running, queued } = await held(ctx);
    const waiting = await parked(ctx, await wentTo(ctx, thread));
    // Those queued last: one that a run stopped here had taken in is answered with it.
    for (const t of [...running, ...waiting, ...queued]) {
      if (!seen.has(t.run) && await ledTo(ctx, cameWith(t), thread, agent, known)) {
        await halt(ctx, t.run, t, seen, done);
      }
    }
  }
  return done;
}

/** Agents' turns, everywhere: those running, and those queued behind them. */
async function held(ctx: Context): Promise<{ running: Alive[]; queued: Alive[] }> {
  const turns = (await ctx.queued({ processor: "chat.turn" })).map(({ id, data }): Alive => {
    const t = data as unknown as Turn;
    return { ...t, run: t.turn ?? id };
  });
  const lanes = new Set<string>();
  const first = turns.map((t) => lanes.size < lanes.add(`${t.thread}:${t.agent}`).size);
  return { running: turns.filter((_, i) => first[i]), queued: turns.filter((_, i) => !first[i]) };
}

/** The runs waiting on a reply in `threads`: their last step still has some to come. */
async function parked(ctx: Context, threads: string[]): Promise<Alive[]> {
  const messages = ctx.db.collection<Message>("message");
  const steps = await messages.find({ thread: { $in: threads }, awaits: { $exists: true } }, {
    projection: { thread: 1, from: 1, turn: 1, awaits: 1 },
  });
  const waiting = steps.filter((s) => s.awaits?.length && s.turn);
  const sent = await messages.find({ step: { $in: waiting.map((s) => s._id) } });
  return waiting.flatMap((s) => {
    const home = sent.find((m) => m.step === s._id)?.home;
    return home ? [{ ...home, thread: s.thread, agent: s.from, run: s.turn! } as Alive] : [];
  });
}

/** Where what agents in `thread` sent went, and what those there sent on. */
async function wentTo(ctx: Context, thread: string): Promise<string[]> {
  const went = new Set([thread]);
  for (let from = [thread]; from.length;) {
    const sent = await ctx.db.collection<Message>("message").find({
      "home.thread": { $in: from },
      $or: [{ subthread: { $exists: true } }, { thread: { $nin: from } }],
    }, { projection: { thread: 1, subthread: 1 } });
    from = [...new Set(sent.map((m) => m.subthread ?? m.thread))].filter((t) => !went.has(t));
    for (const t of from) went.add(t);
  }
  return [...went];
}

/**
 * Whether what agents working in `thread` (or `agent` alone) sent led to `message`: back through
 * what each message's run was answering, up to a person's.
 */
async function ledTo(
  ctx: Context,
  message: string,
  thread: string,
  agent: string | undefined,
  known: Map<string, boolean>,
): Promise<boolean> {
  const met: string[] = [];
  let found = false;
  for (let id: string | undefined = message; id;) {
    if (known.has(id)) {
      found = known.get(id)!;
      break;
    }
    met.push(id);
    const m: Message | null = await ctx.db.collection<Message>("message").findOne({ _id: id });
    found = m?.home?.thread === thread && (!agent || m.from === agent);
    id = found || !m?.hops ? undefined : m.home?.trigger ?? m.replyTo;
  }
  for (const id of met) known.set(id, found);
  return found;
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
  const steps = mine.filter((m) => m.toolCalls !== undefined);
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
      await answer(ctx, t, run, "(stopped)", { stopped: true, took: tookBy(mine) });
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
