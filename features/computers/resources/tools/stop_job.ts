/**
 * `stop_job`: one of the agent's background jobs stopped, its call (or an
 * older watch) settled first, waking nobody: it isn't told it ended.
 */
import { tool } from "../../../chat/contract.ts";
import { watchOf, watchTimer } from "../../lib/job-watch.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  description: "Stops one of your background jobs (you aren't told it ended: you stopped it).",
  run: (input: { id: string; computer?: Computer }, ctx) =>
    on(ctx, WORK.jobsStop, input, undefined, {
      // Stopped by its agent, it isn't told: its watch goes first (only its own: another's job
      // isn't there to stop).
      before: async (where) => {
        const id = watchOf(where.desk.computer, String(input.id));
        const system = ctx.as();
        const gone = await system.db.collection("jobWatch").deleteOne({
          _id: id,
          agent: ctx.agent,
          "scope.who": where.scope.who,
        });
        if (gone.deletedCount) await system.unschedule(watchTimer(id));
        // Its call is over, told to nobody (an outcome, and no wake).
        await system.db.collection("call").updateMany({
          kind: "job",
          "job.computer": where.desk.computer,
          "job.id": String(input.id),
          agent: ctx.agent,
          "pending.0": { $exists: true },
        }, { $set: { pending: [], silent: true, outcome: "stopped" } });
      },
    }),
});
