/**
 * `read_board`, for agents: a board's own fields and its columns in order, with their cards, each
 * with its id and what it holds, and what a card entering one starts. Of a finished column
 * it's the latest, the last finished on top, and older ones are read by asking for more.
 */
import { namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import type { BoardField, Card } from "../../contract.ts";
import { onBoard, valueSaid } from "../../lib/board-fields.ts";
import { countSaid, LATEST } from "../../lib/cards.ts";
import { dueSaid, todayOf } from "../../lib/dates.ts";
import { shownIn } from "../../lib/order.ts";
import { assigneeSaid, peopleIn, type Someone } from "../../lib/people.ts";
import { named } from "../../lib/said.ts";
import { inWords, usesOf } from "../../lib/uses.ts";
import {
  boardNamed,
  cardsOn,
  ELSEWHERE,
  fieldsSaid,
  gist,
  type In,
  inSpace,
} from "../../lib/tools.ts";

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
    "start work when a card enters them. A finished column has its latest on top. Read it before you change it." +
    ELSEWHERE,
  run: async ({ board: typed, latest = LATEST, in: there }: {
    in?: In;
    /** Its name or id. */
    board?: string;
    /**
     * How many of the latest cards of a finished column: 50, unless given.
     * @integer
     * @minimum 1
     */
    latest?: number;
  }, ctx) => {
    const where = await workIn(ctx, there, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    const board = await boardNamed(ctx, space, typed);
    if (typeof board === "string") return board;
    const [{ cards, older }, people, uses] = await Promise.all([
      cardsOn(ctx, board, latest),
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
      const here = shownIn(column, cards.filter((c) => c.column === column.id));
      const done = column.stage === "done";
      const starts = [...new Set(uses.filter((u) => u.starts && u.column === column.id))]
        .map((u) => u.name);
      return [
        `## ${column.name} (${countSaid(here.length, older.includes(column.id))})`,
        ...(starts.length ? [`A card that enters it starts ${inWords(starts)}.`] : []),
        ...(here.length
          ? here.map((c) => cardLine(c, fields, people, today, done, gone))
          : ["(empty)"]),
        ...(older.includes(column.id)
          ? [`There are older ones below these: to read them, give latest: ${latest * 2}.`]
          : []),
      ].join("\n");
    });
    const total = countSaid(cards.length, older.length > 0);
    return [
      `Board ${named(board)}: ${board.columns.length} columns, ${total} card${
        total === "1" ? "" : "s"
      }${board.archived ? " (archived)" : ""}.`,
      ...(board.description ? [`About: ${gist(board.description, 600)}`] : []),
      ...(fields.length ? [`Fields: ${fieldsSaid(fields)}`] : []),
      "",
      ...sections,
    ].join("\n");
  },
});
