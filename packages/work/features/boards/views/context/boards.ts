/**
 * What an agent knows each turn of its space's boards (the `boards`
 * context): each one in use, what it's for, and its cards under way or
 * blocked, by the stage their columns stand for. So a goal said long ago, and
 * what's waiting on it, stay in its prompt after the messages that set them
 * leave it. The rest is `read_board`'s.
 *
 * As any turn context, it's told again when it says something else than what
 * the agent still has, so it says only what matters when it changes: no counts,
 * and cards in the order they were made, not where they're dragged.
 */
import type { ViewContext } from "pairz";
import type { Thread } from "pairz/features/chat/contract";
import { nameOf, namesIn } from "pairz/features/spaces/contract";
import type { Board, Card, Stage } from "../../contract.ts";
import { cardNamed, named } from "../../lib/said.ts";
import { gist } from "../../lib/tools.ts";

/** At most this many boards, and cards among them: of the rest, it says that there are more. */
const LISTED = 24;

const ACTIVE: readonly Stage[] = ["doing", "blocked"];

export default (thread: Thread, ctx: ViewContext): string | undefined => {
  if (!thread.in) return undefined;
  const boards = ctx.db.collection<Board>("board").find(
    { in: thread.in, archived: { $exists: false } },
    { sort: { at: -1 } },
  );
  if (boards.status !== "ready" || !boards.value.length) return undefined;
  const listed = boards.value.slice(0, LISTED).map((board) => ({
    board,
    columns: board.columns.filter((c) => ACTIVE.includes(c.stage)),
  }));
  const cards = ctx.db.collection<Card>("card").find({
    in: thread.in,
    // Each column by its own value, not `$in`: PostgreSQL then finds each through the index.
    $or: listed.flatMap(({ board, columns }) =>
      columns.map((c) => ({ board: board._id, column: c.id }))
    ),
  }, {
    sort: { at: 1, _id: 1 },
    projection: { board: 1, column: 1, title: 1, assignee: 1 },
  });
  if (cards.status !== "ready") return undefined;
  const names = namesIn(ctx, cards.value.flatMap((c) => c.assignee ?? []));
  const busy = new Set(cards.value.map((c) => c.board)).size;
  // Each board its share, so one with many doesn't hide another's.
  const each = Math.max(1, Math.floor(LISTED / Math.max(1, busy)));
  return [
    "This space's boards, with what each is for and its cards under way or blocked " +
    "(read_board has the rest):",
    ...listed.flatMap(({ board, columns }) => {
      const its = columns.flatMap((column) =>
        cards.value.filter((c) => c.board === board._id && c.column === column.id)
          .map((card) =>
            `  - ${column.name}: ${cardNamed({ ...card, title: gist(card.title, 120) })}` +
            (card.assignee ? `, for ${nameOf(card.assignee, names)}` : "")
          )
      );
      return [
        `- ${named(board)}${board.description ? `: ${gist(board.description, 300)}` : ""}`,
        ...its.slice(0, each),
        ...(its.length > each ? ["  - and more"] : []),
      ];
    }),
    ...(boards.value.length > LISTED ? ["- and more boards (list_boards)"] : []),
  ].join("\n");
};
