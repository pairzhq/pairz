import type { Routine } from "pairz/features/routines/contract";
import type { WorkflowUse, WorkflowUses } from "../../workflows/contract.ts";
import { columnsOf, fieldsOf, onWorkflow } from "../lib/entering.ts";

// The routines that start at a workflow's columns or name its fields (workflows' `workflowUses`), read as
// the system: whoever takes one off is told by name what would stop.
export default {
  routines: {
    find: async (workflow, ctx) => {
      const routines = await ctx.as().db.collection<Routine>("routine").find({
        in: workflow.in,
        "schedule.kind": "event",
      });
      return routines.filter((r) => onWorkflow(r, workflow._id)).flatMap((r): WorkflowUse[] => {
        const name = `the routine “${r.name}”`;
        return [
          ...columnsOf(r).map((column): WorkflowUse => ({
            name,
            column,
            ...(r.paused ? {} : { starts: true }),
          })),
          ...fieldsOf(r).map((field) => ({ name, field })),
        ];
      });
    },
  } satisfies WorkflowUses,
};
