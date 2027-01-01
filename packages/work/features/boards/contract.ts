/**
 * The boards feature's contract: what other code may import from it. The
 * shapes of its documents (a `board` and its `card`s, both living `in` a
 * space) and where a board is on the web. The rest is reached by name: its
 * collections (`board`, `card`), its Actions (`board.create`,
 * `board.update`, `board.delete`, `card.create`, `card.update`,
 * `card.move`, `card.delete`) and the tools agents use them with
 * (`list_boards`, `read_board`, `create_board`, `update_board`,
 * `create_card`, `update_card`, `move_card`).
 *
 * Two resource kinds are other features' to fill: `boardUses`, what of
 * theirs uses a board's columns or fields, so removing one asks first
 * (`BoardUses`), and `boardColumnItems`, what they add to a column's menu
 * (`BoardColumnItem`, for the web).
 */
import type { Context, ViewContext } from "pairz";
import type { IconName } from "pairz/web";

export { shownIn } from "./lib/order.ts";

/** The stages of work there are, first to last: what any board's columns stand for. */
export const STAGES = ["backlog", "todo", "doing", "blocked", "review", "done"] as const;

/** A stage of work. */
export type Stage = typeof STAGES[number];

/**
 * A column of a board: its id (kept when it's renamed), its name, which is the board's own, and
 * the stage of work it stands for (“Lab work” may be `doing`), kept when it's renamed too.
 */
export type Column = { id: string; name: string; stage: Stage };

/** What a board's own field holds. */
export type FieldType = "text" | "number" | "date" | "choice" | "checkbox" | "link";

/** One of a choice's options. `removed`: no longer offered; cards that have it keep it. */
export type FieldOption = { id: string; name: string; removed?: true };

/**
 * A field of a board's own, which its cards hold a value for: its id (made
 * from its name as a column's is, and kept when it's renamed), its name and
 * what it holds. `required`: a card needs it to leave the board's first
 * column. `removed`: off the board, kept so that adding it back shows the
 * values its cards still have.
 */
export type BoardField = {
  id: string;
  name: string;
  type: FieldType;
  required?: boolean;
  /** A choice's, in order. */
  options?: FieldOption[];
  removed?: true;
};

/**
 * A card's value for a field: text and links (`https://…`) as text, a date
 * as `YYYY-MM-DD`, a choice as its option's id, a checkbox as true or false.
 */
export type FieldValue = string | number | boolean;

/** A board in a space: its columns in order, left to right. */
export type Board = {
  _id: string;
  /** The space it's in. */
  in: string;
  name: string;
  description?: string;
  columns: Column[];
  /** Its cards' own fields, in order, then the removed ones; a board from before has none. */
  fields?: BoardField[];
  /** When it was archived: listed apart until it's brought back. */
  archived?: string;
  /** Who made it (`person:ana`, `agent:north`), and when. */
  by?: string;
  at: string;
  /** Who changed it last, and when. */
  updatedBy?: string;
  updated?: string;
};

/** One real outcome on a board: in a column, at an order within it (`shownIn`). */
export type Card = {
  _id: string;
  /** Its board's space. */
  in: string;
  board: string;
  /** Its column's id. */
  column: string;
  /**
   * Where it sits in its column: lowest first, and in a finished column lowest last (`shownIn`
   * puts a column's cards as it shows them). New places take midpoints between neighbours.
   */
  order: number;
  title: string;
  /** Markdown: what it is, how we'll know it's done, what blocks it. */
  description?: string;
  /** Who owns it: `person:<id>` or `agent:<name>`. */
  assignee?: string;
  labels?: string[];
  /** When it's due: `YYYY-MM-DD`. */
  due?: string;
  /** Its board's own fields, by their ids. */
  fields?: Record<string, FieldValue>;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
};

/** Where a card goes in its column: before or after another card, or at the top or bottom. */
export type Place =
  | { before: string }
  | { after: string }
  | { at: "top" | "bottom" };

/** Something that uses a board's column or field, by its id, named as a question about it says. */
export type BoardUse = {
  /** What uses it, as a sentence names it: `the routine “Read the draft”`. */
  name: string;
  field?: string;
  column?: string;
  /** A card entering that column starts it, now: `read_board` says so to agents. */
  starts?: true;
};

/**
 * A `boardUses` resource: what of a feature's uses a board's columns and
 * fields (its routines, its prices…). `board.update` asks each before it
 * removes one: when something uses it, it's refused as `in_use`, naming what
 * does, unless `confirm` says to go on. Asked as whoever changes the board:
 * read as the system (`ctx.as()`) what they may not see but should be told.
 *
 * ```ts
 * resources: {
 *   boardUses: {
 *     routines: { find: async (board, ctx) => [{ name: "the routine “Tidy up”", column: "done" }] },
 *   },
 * }
 * ```
 */
export type BoardUses = {
  find(board: Pick<Board, "_id" | "in">, ctx: Context): BoardUse[] | Promise<BoardUse[]>;
};

/**
 * A `boardColumnItems` resource, on the web: something a feature adds to a
 * column's menu, for those who may change the board (what happens when a card
 * enters it). Chosen, it opens its View: item `{ board, column }` (their
 * ids), hints `{ in }`.
 *
 * A column that has something of it shows its `icon` by its name, which opens
 * the same View, to everyone who sees the board: `marks` says which columns,
 * by id, and in a few words what each has ("2 actions"). It's asked as the
 * board is drawn, with the page's live reads.
 */
export type BoardColumnItem = {
  title: string;
  view: string;
  icon?: IconName;
  /** Among what's added: lowest first. */
  order?: number;
  marks?(board: Board, ctx: ViewContext): Record<string, string>;
};

/** A board's page; `space`, where the person is working (the sidebar marks it). */
export const boardPath = (board: string, space?: string, card?: string): string => {
  const query = [
    ...(space ? [`in=${encodeURIComponent(space)}`] : []),
    ...(card ? [`card=${encodeURIComponent(card)}`] : []),
  ];
  return `/board/${encodeURIComponent(board)}${query.length ? `?${query.join("&")}` : ""}`;
};

/** A space's Board tab. */
export const boardsTab = (space: string) => `/space/${encodeURIComponent(space)}?tab=board`;
