/**
 * `chat.upgradeIntents`: the `intent` records of releases before rc.106 (a
 * turn's step before it committed), kept as the step they were, then
 * deleted. Each open one becomes its step, with what each call returned; a
 * call that never returned says so (`Interrupted before it returned`; a
 * message, that it wasn't sent), and one that asked its person, that it
 * wasn't asked: its request goes (found by the call it ran as: in a step
 * that ran asked calls again, an earlier step's). Its run goes on from the
 * next step, as the retried turn finds it. A run that answered already
 * keeps nothing of it.
 * And a request still waiting on its person's answer, asked in a turn, gets
 * what the agent is told when the answer isn't a yes (`doing`), which those
 * releases never kept: in the words of no feature in particular.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs, so no turn is retried before its step is kept (one of chat's
 * `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeIntents`), with `dryRun` to see
 * first what it would do. Safe to run again: a step it wrote is kept, and an
 * intent it took is gone.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Approval } from "../collections/approval.ts";
import type { Intent } from "../collections/intent.ts";
import type { Thread } from "../collections/thread.ts";
import { SEND } from "../lib/agents.ts";
import { placeIn } from "../lib/chat-of.ts";
import { CUT_SHORT, NOT_SENT } from "../lib/delivery.ts";
import type { Step } from "../lib/types.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** The intents whose runs a read looks up at a time. */
const BATCH = 500;

/** What a call that asked its person says, kept from an intent: its question never counted. */
export const NOT_ASKED = "Not asked: the app was updated while this waited to ask. " +
  "Call it again if you still need it.";

/** What a request asked in a turn says it lets, kept from before it was kept. */
const DOING = "do this";

/** What it did, or would: intents read, steps written, requests withdrawn and told, intents deleted. */
type Upgraded = {
  intents: number;
  steps: number;
  withdrawn: number;
  told: number;
  deleted: number;
};

export default defineAction({
  description: "Keeps the old intents as the steps they were, then deletes them",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const done = await upgrade(ctx.as(), input.dryRun === true);
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (done.intents || done.told || ctx.actor) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeIntents",
        dryRun: input.dryRun === true,
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});

async function upgrade(system: Context, dryRun: boolean): Promise<Upgraded> {
  const intents = system.db.collection<Intent & { _id: string }>("intent");
  const messages = system.db.collection("message");
  const approvals = system.db.collection<Approval>("approval");
  const done: Upgraded = { intents: 0, steps: 0, withdrawn: 0, told: 0, deleted: 0 };
  // The calls whose requests go: their questions never went with a step.
  const gone = new Set<string>();
  // Read once: an intent is a step not committed yet, one at most per run that was running.
  const all = await intents.find({});
  done.intents = all.length;
  for (let from = 0; from < all.length; from += BATCH) {
    const batch = all.slice(from, from + BATCH);
    const runs = batch.map((i) => i._id);
    // Runs that answered already (a Stop's "(stopped)"), and steps written already: nothing to keep.
    const there = new Set(
      (await messages.find({
        _id: { $in: [...runs.map((run) => `${run}:reply`), ...batch.map(stepId)] },
      })).map((m) => m._id),
    );
    // Where their threads are: a step is written where its conversation is.
    const spaces = new Map(
      (await system.db.collection<Thread>("thread").find({
        _id: { $in: [...new Set(batch.map((i) => i.thread))] },
      })).map((t) => [t._id, placeIn(t)]),
    );
    for (const open of batch) {
      if (there.has(`${open._id}:reply`) || there.has(stepId(open))) continue;
      // Its calls that asked: their questions never went with a step, and their requests go. A
      // call run again once answered asked as itself: as the earlier step's call it was.
      const asked = Object.keys(open.asks ?? {}).map((i) =>
        open.again?.[i]?.call ?? `${stepId(open)}:${i}`
      );
      for (const call of asked) gone.add(call);
      done.steps++;
      done.withdrawn += asked.length;
      if (dryRun) continue;
      if (asked.length) {
        await approvals.deleteMany({ call: { $in: asked }, status: "pending" });
      }
      try {
        await messages.insertOne(stepOf(open, spaces.get(open.thread)));
      } catch (error) {
        // Written meanwhile (its turn, retried): kept as it is.
        if ((error as { code?: string }).code !== "duplicate_key") throw error;
      }
    }
  }
  // Requests asked in a turn, still waiting: what a no tells the agent.
  const unsaid = (await approvals.find({
    status: "pending",
    call: { $exists: true },
    doing: { $exists: false },
  })).filter((a) => !gone.has(a.call!));
  done.told = unsaid.length;
  if (!dryRun) {
    if (unsaid.length) {
      await approvals.updateMany(
        { _id: { $in: unsaid.map((a) => a._id) }, doing: { $exists: false } },
        { $set: { doing: DOING } },
      );
    }
    const { deletedCount } = await intents.deleteMany({});
    done.deleted = deletedCount;
  }
  return done;
}

/** An intent's step: `<run>:<step>`. */
const stepId = (open: Intent & { _id: string }) => `${open._id}:${open.step}`;

/**
 * The step an intent was: each call with what it returned, or that it never did (its message
 * unsent; its question unasked), with the words, state and what it was told it kept.
 */
const stepOf = (open: Intent & { _id: string }, space?: string) => ({
  _id: stepId(open),
  thread: open.thread,
  ...(space ? { in: space } : {}),
  from: open.agent,
  to: [],
  private: true,
  ...(open.text ? { text: open.text } : {}),
  toolCalls: open.calls.map((call, i): Step => ({
    ...call,
    output: open.asks?.[i]
      ? NOT_ASKED
      : open.outputs[i] ?? (call.name === SEND ? NOT_SENT : CUT_SHORT),
  })),
  ...(open.state ? { state: open.state } : {}),
  ...(open.told ? { told: open.told } : {}),
  turn: open._id,
  at: open.at,
});
