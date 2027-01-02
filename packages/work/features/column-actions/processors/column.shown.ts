/**
 * Has a workflow's actions go where it goes: as other spaces come to see it,
 * or stop, each routine that starts at one of its columns for everyone who saw
 * it is for everyone who sees it now. One someone made for fewer stays theirs.
 */
import { defineProcessor } from "pairz";
import type { Routine } from "pairz/features/routines/contract";
import { columnsOf, onWorkflow } from "../lib/entering.ts";

export default defineProcessor({
  on: "workflow.shown",
  start: "now",
  // On its own authority: whoever showed the workflow may in every space it was and is seen by.
  as: "column-actions",
  key: (event) => String(event.data.workflow),
  run: async (ctx, event) => {
    const { workflow, was, now } = event.data as { workflow: string; was: string[]; now: string[] };
    const routines = await ctx.db.collection<Routine>("routine").find({
      "schedule.kind": "event",
      in: was,
    });
    for (const routine of routines) {
      if (!columnsOf(routine).length || !onWorkflow(routine, { _id: workflow, in: was })) continue;
      await ctx.call("seen.set", { on: "routine", id: routine._id, in: now });
    }
  },
});
