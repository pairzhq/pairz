/**
 * `stop_job`: one of the agent's background jobs stopped, marked so first
 * (`ended`), waking nobody: it isn't told it ended.
 */
import { tool } from "../../../chat/contract.ts";
import type { Job } from "../../collections/job.ts";
import { jobTimer } from "../../lib/job-call.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  description: "Stops one of your background jobs (you aren't told it ended: you stopped it).",
  run: (input: { id: string; computer?: Computer }, ctx) =>
    on(ctx, WORK.jobsStop, input, undefined, {
      // Stopped by its agent, it isn't told: it's over first, and its wait goes (only its own:
      // another's job isn't there to stop).
      before: async (where) => {
        const system = ctx.as();
        const jobs = system.db.collection<Job>("job");
        for (
          const job of await jobs.find({
            computer: where.desk.computer,
            id: String(input.id),
            agent: ctx.agent,
            // Not a command in its terminal, given by its commandId: that's interrupted there.
            kind: { $ne: "terminal" },
            ended: { $exists: false },
          })
        ) {
          await jobs.updateOne({ _id: job._id, ended: { $exists: false } }, {
            $set: { ended: "stopped" },
          });
          await system.unschedule(jobTimer(job._id));
        }
      },
    }),
});
