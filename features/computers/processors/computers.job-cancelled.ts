/**
 * A job's call cancelled (a stop ended the turn that started it, `chat.stop`): its job stops
 * too, on its computer. The call is already settled, waking nobody; a computer that isn't
 * there, or no longer has the job, has nothing to stop.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import type { Call } from "../../chat/contract.ts";
import type { JobOfCall } from "../lib/job-call.ts";
import { WORK } from "../lib/workloads.ts";

export default {
  on: "call.updated",
  where: { changed: "outcome", "doc.kind": "job", "doc.outcome": "cancelled" },
  run: async (ctx, event) => {
    const job = (event.data.doc as Call).job as JobOfCall | undefined;
    if (!job) return;
    await ctx.workers.call("computer", job.computer, WORK.jobsStop, {
      scope: job.scope,
      id: job.id,
    }).catch(() => {});
  },
} satisfies ProcessorDef;
