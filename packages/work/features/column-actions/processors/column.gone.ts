/**
 * Pauses the routines that start at a column no card can enter anymore: it
 * was taken off its workflow, or the workflow was archived or deleted. The workflow
 * is read as it is now, so one brought back meanwhile pauses nothing.
 */
import { defineProcessor } from "pairz";
import type { Routine } from "pairz/features/routines/contract";
import type { Workflow } from "../../workflows/contract.ts";
import { onWorkflow } from "../lib/entering.ts";
import { gone } from "../lib/gone.ts";

export default defineProcessor({
  on: ["workflow.updated", "workflow.deleted"],
  where: {
    $or: [{ changed: { $exists: false } }, { changed: "columns" }, { changed: "archived" }],
  },
  start: "now",
  // On its own authority: whoever changed the workflow may not be one who changes the routine.
  as: "column-actions",
  key: (event) => String((event.data.doc as { _id: string })._id),
  run: async (ctx, event) => {
    const workflow = event.data.doc as Workflow;
    const routines = await ctx.db.collection<Routine>("routine").find({
      "schedule.kind": "event",
      paused: { $exists: false },
    });
    for (const routine of routines.filter((r) => onWorkflow(r, workflow))) {
      const why = await gone(routine, ctx);
      if (why) await ctx.call("routine.pause", { routine: routine._id, why });
    }
  },
});
