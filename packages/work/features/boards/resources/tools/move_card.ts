/** `move_card`, for agents: a card to a column of its board, at its top or bottom. */
import { tool, workIn } from "pairz/features/chat/contract";
import { cardNamed, onBoard } from "../../lib/said.ts";
import {
  boardNamed,
  cardFound,
  columnNamed,
  ELSEWHERE,
  type In,
  inSpace,
} from "../../lib/tools.ts";

export default tool({
  code: true,
  offer: inSpace,
  description: "Move a card in this space (by its id from read_board, or its title) to a " +
    "column of its board, by the column's name or id: when its state changes, not later. At " +
    "the column's bottom unless you say top. A card entering some columns starts work: " +
    "read_board says which." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /** Its id, or its title. */
    card: string;
    /** The column's name or id. */
    column: string;
    /** The board's name or id, if the title is on several. */
    board?: string;
    at?: "top" | "bottom";
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const board = input.board ? await boardNamed(ctx, space, input.board) : undefined;
    if (typeof board === "string") return board;
    const found = await cardFound(ctx, space, input.card, board);
    if (typeof found === "string") return found;
    const column = columnNamed(found.board, input.column);
    if (typeof column === "string") return column;
    const from = found.board.columns.find((c) => c.id === found.card.column);
    await ctx.call("card.move", {
      card: found.card._id,
      column: column.id,
      at: input.at ?? "bottom",
    });
    const head = from?.id === column.id
      ? `Moved ${cardNamed(found.card)} to the ${input.at ?? "bottom"} of ${column.name}`
      : `Moved ${cardNamed(found.card)} from ${from?.name ?? "nowhere"} to ${column.name}` +
        (input.at === "top" ? " (at the top)" : "");
    return onBoard(head, found.board);
  },
});
