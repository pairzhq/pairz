/**
 * Runs stopped (`chat.stop` answers which): the jobs they started that their
 * agents were to be told of stop too, on their computers, told to nobody (a
 * command their terminals left running is interrupted, as its agent would).
 * A computer that isn't there, or no longer has the job, has nothing to stop.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import type { Job } from "../collections/job.ts";
import { jobTimer } from "../lib/job-call.ts";
import { WORK } from "../lib/workloads.ts";

export default {
  on: "action.completed",
  where: { action: "chat.stop", "result.runs.0": { $exists: true } },
  // Only stops from now: one long past has nothing left to stop.
  start: "now",
  run: async (ctx, event) => {
    const runs = (event.data.result as { runs: string[] }).runs;
    const system = ctx.as();
    const jobs = system.db.collection<Job>("job");
    for (const job of await jobs.find({ run: { $in: runs }, ended: { $exists: false } })) {
      const { modifiedCount } = await jobs.updateOne(
        { _id: job._id, ended: { $exists: false } },
        { $set: { ended: "cancelled" } },
      );
      if (!modifiedCount) continue;
      await system.unschedule(jobTimer(job._id));
      const [work, input] = job.kind === "terminal"
        ? [WORK.terminal, {
          scope: job.scope,
          ...(job.session ? { session: job.session } : {}),
          commandId: job.id,
          operation: "interrupt",
        }]
        : [WORK.jobsStop, { scope: job.scope, id: job.id }];
      await ctx.workers.call("computer", job.computer, work, input).catch(() => {});
    }
  },
} satisfies ProcessorDef;
