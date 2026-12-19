/** `create_board`, for agents: a board in this space, with the usual columns or the ones named. */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Column } from "../../contract.ts";
import { named } from "../../lib/said.ts";
import { ELSEWHERE, type In, inSpace } from "../../lib/tools.ts";

/**
 * @minLength 1
 * @maxLength 40
 */
type ColumnName = string;

export default tool({
  code: true,
  offer: inSpace,
  description: "Make a board in this space, for work that takes more than one step. It starts " +
    "with Backlog, To do, Doing, Blocked, In review and Done, unless you name its columns." +
    ELSEWHERE,
  run: async ({ name, description, columns, in: there }: {
    in?: In;
    /**
     * @minLength 1
     * @maxLength 80
     */
    name: string;
    /** What it's for, in a line or two. */
    description?: string;
    /** Its columns' names, left to right (only if the usual ones don't fit). */
    columns?: ColumnName[];
  }, ctx) => {
    const where = await workIn(ctx, there, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const made = await ctx.call<{ board: string; name: string; columns: Column[] }>(
      "board.create",
      {
        in: space,
        name,
        ...(description ? { description } : {}),
        ...(columns?.length ? { columns } : {}),
      },
    );
    return `Made the board ${named({ _id: made.board, name: made.name })}, with columns ` +
      `${made.columns.map((c) => c.name).join(", ")}. Add cards with create_card.`;
  },
});
