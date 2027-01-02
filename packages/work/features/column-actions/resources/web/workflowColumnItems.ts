import type { ListedRoutine } from "pairz/features/routines/contract";
import type { WorkflowColumnItem } from "../../../workflows/contract.ts";
import { columnsOf, onWorkflow } from "../../lib/entering.ts";
import { say } from "../../lib/web/words.ts";

// "When a card enters", in each column's menu (workflows' `workflowColumnItems`), marked where it
// has any.
export default {
  actions: {
    get title() {
      return say("title");
    },
    view: "column.actions",
    icon: "play",
    order: 10,
    marks: (workflow, ctx) => {
      const routines = ctx.db.collection("routine")
        .query<ListedRoutine[]>("list", { in: workflow.in }).value ?? [];
      const here = routines.filter((r) => onWorkflow(r, workflow._id)).map(columnsOf);
      return Object.fromEntries(workflow.columns.flatMap(({ id }) => {
        const count = here.filter((columns) => columns.includes(id)).length;
        return count ? [[id, say("count", { count })]] : [];
      }));
    },
  } satisfies WorkflowColumnItem,
};
