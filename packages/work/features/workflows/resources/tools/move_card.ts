/** `move_card`, for agents: a card to a column of its workflow, at its top or bottom. */
import { tool, workIn } from "pairz/features/chat/contract";
import { usual } from "../../lib/order.ts";
import { cardNamed, onWorkflow } from "../../lib/said.ts";
import {
  cardFound,
  columnNamed,
  ELSEWHERE,
  type In,
  inSpace,
  workflowNamed,
} from "../../lib/tools.ts";

export default tool({
  code: true,
  offer: inSpace,
  description: "Move a card in this space (by its id from read_workflow, or its title) to a " +
    "column of its workflow, by the column's name or id: when its state changes, not later. At " +
    "the column's bottom (a finished column's top) unless you say. A card entering some columns starts work: " +
    "read_workflow says which." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /** Its id, or its title. */
    card: string;
    /** The column's name or id. */
    column: string;
    /** The workflow's name or id, if the title is on several. */
    workflow?: string;
    at?: "top" | "bottom";
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const workflow = input.workflow ? await workflowNamed(ctx, space, input.workflow) : undefined;
    if (typeof workflow === "string") return workflow;
    const found = await cardFound(ctx, space, input.card, workflow);
    if (typeof found === "string") return found;
    const column = columnNamed(found.workflow, input.column);
    if (typeof column === "string") return column;
    const from = found.workflow.columns.find((c) => c.id === found.card.column);
    const at = input.at ?? usual(column);
    await ctx.call("card.move", { card: found.card._id, column: column.id, at });
    const head = from?.id === column.id
      ? `Moved ${cardNamed(found.card)} to the ${at} of ${column.name}`
      : `Moved ${cardNamed(found.card)} from ${from?.name ?? "nowhere"} to ${column.name}` +
        (input.at === "top" ? " (at the top)" : "");
    return onWorkflow(head, found.workflow);
  },
});
