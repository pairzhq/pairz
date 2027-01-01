/** `list_boards`, for agents: the boards in this space, with how many cards each column holds. */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Board } from "../../contract.ts";
import { countSaid } from "../../lib/cards.ts";
import { named } from "../../lib/said.ts";
import { boardsOf, cardsOn, ELSEWHERE, gist, type In, inSpace } from "../../lib/tools.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "List the boards in this conversation's space: each one's name, link, and how " +
    "many cards are in each column (50+: that many and older ones). Read one with read_board." +
    ELSEWHERE,
  run: async (input: { in?: In }, ctx) => {
    const where = await workIn(ctx, input.in, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    const boards = await boardsOf(ctx, space);
    if (!boards.length) return "No boards in this space yet. Make one with create_board.";
    const line = async (b: Board) => {
      const { cards, older } = await cardsOn(ctx, b);
      const columns = b.columns.flatMap((c) => {
        const n = cards.filter((card) => card.column === c.id).length;
        return n ? [`${c.name} ${countSaid(n, older.includes(c.id))}`] : [];
      });
      const total = countSaid(cards.length, older.length > 0);
      return `- ${named(b)}: ` +
        (cards.length
          ? `${total} card${total === "1" ? "" : "s"} (${columns.join(", ")})`
          : "no cards yet") +
        (b.description ? `. ${gist(b.description, 120)}` : "");
    };
    const active = boards.filter((b) => !b.archived);
    const archived = boards.filter((b) => b.archived);
    return [
      `${active.length} board${active.length === 1 ? "" : "s"} in ${
        space === ctx.in ? "this" : "that"
      } space:`,
      ...await Promise.all(active.map(line)),
      ...(archived.length ? ["Archived:", ...await Promise.all(archived.map(line))] : []),
    ].join("\n");
  },
});
