/**
 * `chat.upgradeCalls`: the `call` records of releases before rc.106, kept as
 * chat keeps what comes back now (lib/awaits.ts), then deleted. An open call
 * (still owed a reply, not silenced by a stop) becomes its message's `turn`,
 * `mode`, `step` and `home`, so a reply after the deploy goes back to its
 * run: in `await` mode, while the run waits, its entries go on its step's
 * `awaits` too, and the last reply resumes it (one there already checks
 * itself off, as a run does once its step is written); in `notify` mode,
 * unless the run was stopped, a reply wakes its agent at home. A park whose
 * replies were all in, its run not over, is resumed, and a notify call whose
 * last reply came in wakes its agent, as `chat.call` did: with the ids it
 * gave them, so each goes once, if it never went (a handover between the
 * reply and `chat.call`). A job's call is computers' to take
 * (`computer.upgradeJobs`).
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (one of chat's `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeCalls`), with `dryRun` to see
 * first what it would do. Safe to run again: a call it took is gone.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Call } from "../collections/call.ts";
import type { Message } from "../collections/message.ts";
import { awaitOf, early, type Home } from "../lib/awaits.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** The runs a read of their answers takes at a time. */
const BATCH = 500;

/** What it did, or would: calls read, open ones taken, runs resumed, agents woken, calls deleted. */
type Upgraded = { calls: number; open: number; resumed: number; woken: number; deleted: number };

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
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (done.calls || ctx.actor) {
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
  const done: Upgraded = { calls: 0, open: 0, resumed: 0, woken: 0, deleted: 0 };
  // The parks of runs not over, by step: whether every call of it is settled, and how to resume.
  const parks = new Map<string, { settled: boolean; asked: boolean; call: Call }>();
  // The steps whose `awaits` it wrote: what each waits on, and where it goes back to.
  const waiting = new Map<string, { agent: string; entries: string[]; home: Home }>();
  // Read once: calls are kept from rc.104 on, two releases, and nothing indexes them now, so
  // reading in pages would read them all again for each (`_id` ranges aren't the store's key).
  const all = await calls.find({ kind: { $ne: "job" } });
  done.calls = all.length;
  for (let from = 0; from < all.length; from += BATCH) {
    const batch = all.slice(from, from + BATCH);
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
      // Its last reply came, and `chat.call` may never have woken its agent: as it would have.
      const settled = !call.pending.length && !call.silent;
      if (call.mode === "notify" && settled && typeof call.settledBy === "string") {
        done.woken++;
        if (!dryRun) await wake(system, call, call.settledBy);
      }
      if (!open) continue;
      done.open++;
      if (dryRun) continue;
      const step = stepOf(call);
      const home: Home = {
        thread: call.thread,
        trigger: call.trigger,
        hops: call.hops,
        ...(call.by ? { by: call.by } : {}),
      };
      await messages.updateOne({ _id: call._id }, {
        $set: { turn: call.turn, mode: call.mode, step, home },
      });
      if (call.mode === "await") {
        const entries = call.pending.map((to) => awaitOf(call._id, to));
        await messages.updateOne({ _id: step }, { $addToSet: { awaits: { $each: entries } } });
        const kept = waiting.get(step) ?? { agent: call.agent, entries: [], home };
        kept.entries.push(...entries);
        waiting.set(step, kept);
      }
    }
  }
  // Replies there already (none, unless written past rc.105's own check): checked off, as a
  // run does once its step is written; if none is left, it resumes.
  for (const [step, { agent, entries, home }] of waiting) {
    await early(system, agent, { _id: step, thread: home.thread, at: "" }, entries, home);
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

/**
 * The turn `chat.call` started for a notify call whose last reply came in: its agent, at home,
 * answering that reply, for whom its run worked; once, by its id.
 */
const wake = (system: Context, call: Call, reply: string) =>
  system.emit("turn.requested", {
    thread: call.thread,
    agent: call.agent,
    trigger: reply,
    hops: typeof call.replyHops === "number" ? call.replyHops : call.hops,
    ...(call.by ? { by: call.by } : {}),
  }, { id: `${call._id}:settled` });
