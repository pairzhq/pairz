/** `list_boards`, for agents: the boards in this space, with how many cards each column holds. */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Board, Card } from "../../contract.ts";
import { named } from "../../lib/said.ts";
import { boardsOf, ELSEWHERE, gist, type In, inSpace } from "../../lib/tools.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "List the boards in this conversation's space: each one's name, link, and how " +
    "many cards are in each column. Read one with read_board." + ELSEWHERE,
  run: async (input: { in?: In }, ctx) => {
    const where = await workIn(ctx, input.in, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    const boards = await boardsOf(ctx, space);
    if (!boards.length) return "No boards in this space yet. Make one with create_board.";
    const cards = await ctx.db.collection<Card>("card").find({ in: space });
    const line = (b: Board) => {
      const n = (column: string) =>
        cards.filter((c) => c.board === b._id && c.column === column).length;
      const total = b.columns.reduce((sum, c) => sum + n(c.id), 0);
      const columns = b.columns.filter((c) => n(c.id)).map((c) => `${c.name} ${n(c.id)}`);
      return `- ${named(b)}: ` +
        (total
          ? `${total} card${total === 1 ? "" : "s"} (${columns.join(", ")})`
          : "no cards yet") +
        (b.description ? `. ${gist(b.description, 120)}` : "");
    };
    const active = boards.filter((b) => !b.archived);
    const archived = boards.filter((b) => b.archived);
    return [
      `${active.length} board${active.length === 1 ? "" : "s"} in ${
        space === ctx.in ? "this" : "that"
      } space:`,
      ...active.map(line),
      ...(archived.length ? ["Archived:", ...archived.map(line)] : []),
    ].join("\n");
  },
});
