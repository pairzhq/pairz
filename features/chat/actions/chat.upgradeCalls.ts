/**
 * `chat.upgradeCalls`: the `call` records of releases before rc.106, kept as
 * chat keeps what comes back now (lib/awaits.ts), then deleted. An open call
 * (still owed a reply, not silenced by a stop) becomes its message's `turn`,
 * `mode`, `step` and `home`, so a reply after the deploy goes back to its
 * run: in `await` mode, while the run waits, its entries go on its step's
 * `awaits` too, and the last reply resumes it; in `notify` mode, unless the
 * run was stopped, a reply wakes its agent at home. A park whose replies were
 * all in, its run not over, is resumed (its resume's id is the one
 * `chat.call` gave it: once, if it went already). Its notify replies that
 * came in already woke their agents then, and don't again. A job's call is
 * computers' to take (`computer.upgradeJobs`).
 *
 * It runs by itself once, as the runtime first starts with it (chat's
 * `chat.upgradeCalls` schedule: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeCalls`), with `dryRun` to see
 * first what it would do. Safe to run again, and at once with the app's own
 * traffic: what it writes is what a reply needs, and a call it took is gone.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Call } from "../collections/call.ts";
import type { Message } from "../collections/message.ts";
import { awaitOf } from "../lib/awaits.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** The calls a read takes at a time. */
const BATCH = 500;

/** What it did, or would: calls read, open ones taken, runs resumed, calls deleted. */
type Upgraded = { calls: number; open: number; resumed: number; deleted: number };

/** The step that sent a message or asked a question (`<run>:<step>:<i>`, `…:<i>:question`). */
const stepOf = (call: Call) =>
  call.parked ?? call._id.replace(/:question$/, "").replace(/:[^:]*$/, "");

export default defineAction({
  description: "Keeps the old calls as chat keeps what comes back now, then deletes them",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const done = await upgrade(ctx.as(), input.dryRun === true);
    // On its own, on a deploy: it says what it did, and nothing when there was nothing to do.
    if (done.calls || ctx.scheduled === undefined) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeCalls",
        dryRun: input.dryRun === true,
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});

async function upgrade(system: Context, dryRun: boolean): Promise<Upgraded> {
  const calls = system.db.collection<Call>("call");
  const messages = system.db.collection<Message>("message");
  const done: Upgraded = { calls: 0, open: 0, resumed: 0, deleted: 0 };
  // The parks of runs not over, by step: whether every call of it is settled, and how to resume.
  const parks = new Map<string, { settled: boolean; asked: boolean; call: Call }>();
  for (let after = "";;) {
    const batch = await calls.find(
      { _id: { $gt: after }, kind: { $ne: "job" } },
      { sort: { _id: 1 }, limit: BATCH },
    );
    if (!batch.length) break;
    after = batch[batch.length - 1]._id;
    done.calls += batch.length;
    const runs = [...new Set(batch.map((c) => c.turn))];
    const answers = new Map(
      (await messages.find({ _id: { $in: runs.map((run) => `${run}:reply`) } }))
        .map((m) => [m._id, m]),
    );
    for (const call of batch) {
      // Nothing goes back to a stopped run, and a run that answered waits on nothing.
      const answer = answers.get(`${call.turn}:reply`);
      if (answer?.stopped || (answer && call.mode === "await")) continue;
      const open = call.pending.length > 0 && !call.silent;
      if (call.mode === "await" && call.parked) {
        const park = parks.get(call.parked) ?? { settled: true, asked: false, call };
        park.settled &&= !open && !call.silent;
        park.asked ||= call.kind === "ask";
        parks.set(call.parked, park);
      }
      if (!open) continue;
      done.open++;
      if (dryRun) continue;
      const step = stepOf(call);
      await messages.updateOne({ _id: call._id }, {
        $set: {
          turn: call.turn,
          mode: call.mode,
          step,
          home: {
            thread: call.thread,
            trigger: call.trigger,
            hops: call.hops,
            ...(call.by ? { by: call.by } : {}),
          },
        },
      });
      if (call.mode === "await") {
        await messages.updateOne({ _id: step }, {
          $addToSet: { awaits: { $each: call.pending.map((to) => awaitOf(call._id, to)) } },
        });
      }
    }
  }
  // A park whose replies were all in, its run not over: its resume, if it never went (once).
  for (const [step, { settled, asked, call }] of parks) {
    if (!settled) continue;
    done.resumed++;
    if (dryRun) continue;
    await messages.updateOne({ _id: step, awaits: { $exists: false } }, { $set: { awaits: [] } });
    await system.emit("turn.requested", {
      thread: call.thread,
      agent: call.agent,
      trigger: call.trigger,
      hops: call.hops,
      turn: call.turn,
      ...(asked ? { step } : {}),
      ...(call.by ? { by: call.by } : {}),
    }, { id: `${call.turn}:${step}:resumed` });
  }
  if (!dryRun) {
    const { deletedCount } = await calls.deleteMany({ kind: { $ne: "job" } });
    done.deleted = deletedCount;
  }
  return done;
}
