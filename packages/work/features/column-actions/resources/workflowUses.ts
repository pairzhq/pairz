import type { Routine } from "pairz/features/routines/contract";
import type { BoardUse, BoardUses } from "../../boards/contract.ts";
import { columnsOf, fieldsOf, onBoard } from "../lib/entering.ts";

// The routines that start at a board's columns or name its fields (boards' `boardUses`), read as
// the system: whoever takes one off is told by name what would stop.
export default {
  routines: {
    find: async (board, ctx) => {
      const routines = await ctx.as().db.collection<Routine>("routine").find({
        in: board.in,
        "schedule.kind": "event",
      });
      return routines.filter((r) => onBoard(r, board._id)).flatMap((r): BoardUse[] => {
        const name = `the routine “${r.name}”`;
        return [
          ...columnsOf(r).map((column): BoardUse => ({
            name,
            column,
            ...(r.paused ? {} : { starts: true }),
          })),
          ...fieldsOf(r).map((field) => ({ name, field })),
        ];
      });
    },
  } satisfies BoardUses,
};
