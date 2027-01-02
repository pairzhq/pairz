import type { ListedRoutine } from "pairz/features/routines/contract";
import type { BoardColumnItem } from "../../../boards/contract.ts";
import { columnsOf, onBoard } from "../../lib/entering.ts";
import { say } from "../../lib/web/words.ts";

// "When a card enters", in each column's menu (boards' `boardColumnItems`), marked where it has any.
export default {
  actions: {
    get title() {
      return say("title");
    },
    view: "column.actions",
    icon: "play",
    order: 10,
    marks: (board, ctx) => {
      const routines = ctx.db.collection("routine")
        .query<ListedRoutine[]>("list", { in: board.in }).value ?? [];
      const here = routines.filter((r) => onBoard(r, board._id)).map(columnsOf);
      return Object.fromEntries(board.columns.flatMap(({ id }) => {
        const count = here.filter((columns) => columns.includes(id)).length;
        return count ? [[id, say("count", { count })]] : [];
      }));
    },
  } satisfies BoardColumnItem,
};
