/**
 * `computer.upgradeJobs`: jobs agents are to be told of, as releases before
 * rc.106 kept them (chat's `call`, kind `job`, and the older `jobWatch`),
 * kept as jobs (collections/job.ts), their waits armed again
 * (`computer.watch`), then the old records deleted. A call or watch still
 * open becomes a job not ended, told as any is: at home, from the system
 * (a watch's, for the person it was kept for); one already settled is only
 * deleted.
 *
 * It runs by itself once, as the runtime first starts with it (computers'
 * `computer.upgradeJobs` schedule: a deploy), and operators call it
 * (`POST /maintenance/actions/computer.upgradeJobs`), with `dryRun` to see
 * first what it would do. Safe to run again: a job it kept is kept once.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import { isMaintenance } from "../../maintenance/contract.ts";
import type { Job } from "../collections/job.ts";
import type { JobWatch } from "../collections/jobWatch.ts";
import { jobTimer } from "../lib/job-call.ts";

/** Where a job's call kept its job (`call.job`). */
type JobOfCall = Pick<Job, "computer" | "id" | "name" | "scope" | "in"> & {
  origin?: Record<string, unknown>;
};

/**
 * A job's call, as chat kept it before rc.106 (its `call` collection, read by name: chat's own
 * type is no other feature's to import): the fields this reads.
 */
type Call = {
  _id: string;
  kind?: string;
  // The run that started the job, its agent, home thread and hops, and whom it worked for.
  turn: string;
  agent: string;
  thread: string;
  hops: number;
  by?: { kind: string; id: string; [field: string]: unknown };
  // Whom it still owed word of the job's end: none, it's settled.
  pending: string[];
  job?: JobOfCall;
  at: string;
};

/** What it did, or would: open calls and watches kept as jobs; all the old records deleted. */
type Upgraded = { calls: number; watches: number; deleted: number };

export default defineAction({
  description: "Keeps the jobs agents are told of, kept the old ways, as jobs",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const done = await upgrade(ctx.as(), input.dryRun === true);
    // On its own, on a deploy: it says what it did, and nothing when there was nothing to do.
    if (done.calls || done.watches || done.deleted || ctx.scheduled === undefined) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "computer.upgradeJobs",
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
  const watches = system.db.collection<JobWatch>("jobWatch");
  const jobs = system.db.collection<Job>("job");
  const done: Upgraded = { calls: 0, watches: 0, deleted: 0 };
  const kept: { job: Job; timer: string }[] = [];
  for (const call of await calls.find({ kind: "job", "pending.0": { $exists: true } })) {
    const job = call.job;
    if (!job) continue;
    kept.push({
      job: {
        _id: call._id,
        computer: job.computer,
        id: job.id,
        name: job.name,
        scope: job.scope,
        in: job.in,
        agent: call.agent,
        thread: call.thread,
        run: call.turn,
        call: call._id,
        hops: call.hops,
        ...(call.by || job.origin
          ? { by: { ...call.by!, ...(job.origin ? { origin: job.origin } : {}) } }
          : {}),
        at: call.at,
      },
      // Its timer, as those releases named it.
      timer: `computer.watch:call:${call._id}`,
    });
    done.calls++;
  }
  for (const watch of await watches.find({})) {
    kept.push({
      job: {
        _id: watch._id,
        computer: watch.computer,
        id: watch.job,
        name: watch.name,
        scope: watch.scope,
        in: watch.in,
        agent: watch.agent,
        thread: watch.thread,
        hops: 0,
        by: {
          kind: "person",
          id: watch.person,
          ...(watch.origin ? { origin: watch.origin } : {}),
        },
        at: watch.at,
      },
      timer: `computer.watch:${watch._id}`,
    });
    done.watches++;
  }
  if (dryRun) {
    done.deleted = (await calls.find({ kind: "job" })).length + (await watches.find({})).length;
    return done;
  }
  for (const { job, timer } of kept) {
    const { _id, ...rest } = job;
    await jobs.updateOne({ _id }, { $setOnInsert: rest }, { upsert: true });
    await system.unschedule(timer);
    await system.schedule("computer.watch", { job: _id }, { at: Date.now(), id: jobTimer(_id) });
  }
  done.deleted = (await calls.deleteMany({ kind: "job" })).deletedCount +
    (await watches.deleteMany({})).deletedCount;
  return done;
}
