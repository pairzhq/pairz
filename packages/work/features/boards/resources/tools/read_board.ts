/**
 * `read_board`, for agents: a board's own fields and its columns in order, with their cards, each
 * with its id and what it holds, and what a card entering one starts.
 */
import { namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import type { BoardField, Card } from "../../contract.ts";
import { onBoard, valueSaid } from "../../lib/board-fields.ts";
import { stageOf } from "../../lib/columns.ts";
import { dueSaid, todayOf } from "../../lib/dates.ts";
import { byOrder } from "../../lib/order.ts";
import { assigneeSaid, peopleIn, type Someone } from "../../lib/people.ts";
import { named } from "../../lib/said.ts";
import { inWords, usesOf } from "../../lib/uses.ts";
import { boardNamed, ELSEWHERE, fieldsSaid, gist, type In, inSpace } from "../../lib/tools.ts";

/** A card as `read_board` lists it: id, title, owner, labels, due, fields, a line of its text. */
function cardLine(
  card: Card,
  fields: BoardField[],
  people: Someone[],
  today: string,
  done: boolean,
  names: Record<string, string>,
): string {
  const parts = [
    `- [${card._id}] ${card.title}`,
    assigneeSaid(card.assignee, people, names),
    ...(card.labels?.length ? [`labels: ${card.labels.join(", ")}`] : []),
    ...(card.due ? [dueSaid(card.due, today, done)] : []),
    ...fields.flatMap((f) => {
      const value = card.fields?.[f.id];
      return value === undefined ? [] : [`${f.name}: ${gist(valueSaid(f, value))}`];
    }),
  ];
  const about = gist(card.description);
  return parts.join(" · ") + (about ? `\n  ${about}` : "");
}

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "Read a board in this space (by its name or id; without one, the space's " +
    "first): its own fields, and its columns in order, with their cards, each with its id, " +
    "title, owner, labels, due date, fields and a line of its description, and which columns " +
    "start work when a card enters them. Read it before you change it." + ELSEWHERE,
  run: async ({ board: typed, in: there }: {
    in?: In;
    /** Its name or id. */
    board?: string;
  }, ctx) => {
    const where = await workIn(ctx, there, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    const board = await boardNamed(ctx, space, typed);
    if (typeof board === "string") return board;
    const [cards, people, uses] = await Promise.all([
      ctx.db.collection<Card>("card").find({ in: space, board: board._id }),
      peopleIn(ctx, space),
      usesOf(ctx, board),
    ]);
    // Cards' owners since gone from the space: by their names still.
    const gone = await namesFor(
      ctx,
      cards.flatMap((c) =>
        c.assignee?.startsWith("person:") && !people.some((p) => p.key === c.assignee)
          ? [c.assignee]
          : []
      ),
    );
    const today = todayOf();
    const fields = onBoard(board);
    const sections = board.columns.map((column) => {
      const here = byOrder(cards.filter((c) => c.column === column.id));
      const done = stageOf(column) === "done";
      const starts = [...new Set(uses.filter((u) => u.starts && u.column === column.id))]
        .map((u) => u.name);
      return [
        `## ${column.name} (${here.length})`,
        ...(starts.length ? [`A card that enters it starts ${inWords(starts)}.`] : []),
        ...(here.length
          ? here.map((c) => cardLine(c, fields, people, today, done, gone))
          : ["(empty)"]),
      ].join("\n");
    });
    // Cards in a column the board no longer has (shouldn't happen): shown, not lost.
    const lost = cards.filter((c) => !board.columns.some((col) => col.id === c.column));
    return [
      `Board ${named(board)}: ${board.columns.length} columns, ${cards.length} card${
        cards.length === 1 ? "" : "s"
      }${board.archived ? " (archived)" : ""}.`,
      ...(board.description ? [`About: ${gist(board.description, 600)}`] : []),
      ...(fields.length ? [`Fields: ${fieldsSaid(fields)}`] : []),
      "",
      ...sections,
      ...(lost.length
        ? ["## (no column)", ...lost.map((c) => cardLine(c, fields, people, today, false, gone))]
        : []),
    ].join("\n");
  },
});
