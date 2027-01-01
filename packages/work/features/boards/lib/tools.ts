/**
 * What boards' tools for agents share (`resources/tools/`), wherever their
 * conversation is in a space: that space's boards. `list_boards`,
 * `read_board` (one by name or id, or the space's first: its columns and
 * their cards, each with its id), `create_board`, `update_board`,
 * `create_card`, `update_card` and `move_card`. They call the boards'
 * Actions as the agent working for its person, so the rules
 * keep them to that space and to what both may do there. People and agents
 * are named as people say them (`me`, "North", an email), matched against
 * who's in the space. Answers are short and name the board with its link.
 * What an Action refuses (a public failure: a viewer can't change a board)
 * fails the call with its words, and a write that needs the person's yes
 * (`needs_approval`) waits for it: neither is caught here.
 */
import type { Thread, ToolContext } from "pairz/features/chat/contract";
import type { Board, BoardField, Card, Column } from "../contract.ts";
import { fieldOf, fieldSaid, type GivenValues, kept, onBoard, valueSaid } from "./board-fields.ts";
import { cardReads, cardsRead } from "./cards.ts";
import { columnOf, fold } from "./columns.ts";
import { everyone, shown, type Someone, whoIs } from "./people.ts";
import { cardNamed, named } from "./said.ts";

export type Ctx = ToolContext;

export const inSpace = (_agent: string, thread: Thread) => !!thread.in;

/** Each tool works here, or in another space its work reaches. */
export const ELSEWHERE = " In another space you can work in, give in (its id).";

/** At most `most` characters of `text`, on one line. */
export const gist = (text: string | undefined, most = 160) => {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > most ? `${flat.slice(0, most - 1).trimEnd()}…` : flat;
};

/** The space's boards, oldest first. */
export const boardsOf = async (ctx: Ctx, space: string) =>
  await ctx.db.collection<Board>("board").find({ in: space }, { sort: { at: 1 } });

/** A board's cards, with the latest `latest` of each finished column. */
export const cardsOn = async (ctx: Ctx, board: Board, latest?: number) =>
  cardsRead(
    await Promise.all(
      cardReads(board, latest).map((r) =>
        ctx.db.collection<Card>("card").find(r.filter, r.options)
      ),
    ),
    latest,
  );

/** The board `typed` names (its id or name), or the space's first in use; else why not. */
export async function boardNamed(ctx: Ctx, space: string, typed?: string): Promise<Board | string> {
  const boards = await boardsOf(ctx, space);
  const active = boards.filter((b) => !b.archived);
  const asked = typed?.trim();
  if (!asked) {
    return active[0] ??
      (boards.length
        ? `This space's boards are all archived: ${boards.map(named).join(", ")}.`
        : "There's no board in this space yet: make one with create_board.");
  }
  const found = boards.find((b) => b._id === asked) ??
    boards.find((b) => fold(b.name) === fold(asked)) ??
    (() => {
      const close = boards.filter((b) => fold(b.name).includes(fold(asked)));
      return close.length === 1 ? close[0] : undefined;
    })();
  if (found) return found;
  return `No board “${asked}” in this space.` +
    (boards.length ? ` Its boards: ${boards.map(named).join(", ")}.` : " It has none yet.");
}

/** The card `typed` names (its id, or its title) in the space, on `board` if given; else why not. */
export async function cardFound(
  ctx: Ctx,
  space: string,
  typed: string,
  board?: Board,
): Promise<{ card: Card; board: Board } | string> {
  const cards = ctx.db.collection<Card>("card");
  const asked = typed.trim().replace(/^\[|\]$/g, "");
  let card = await cards.findOne({ _id: asked, in: space });
  if (!card) {
    const all = await cards.find({ in: space, ...(board ? { board: board._id } : {}) });
    const exact = all.filter((c) => fold(c.title) === fold(asked));
    const close = exact.length ? exact : all.filter((c) => fold(c.title).includes(fold(asked)));
    if (close.length > 1) {
      return `Several cards match “${asked}”: ` +
        close.slice(0, 6).map((c) => cardNamed(c)).join(", ") + ". Say which by its id.";
    }
    card = close[0] ?? null;
  }
  if (!card) return `No card “${asked}” here. read_board lists the cards with their ids.`;
  const its = board?._id === card.board
    ? board
    : await ctx.db.collection<Board>("board").findOne({ _id: card.board });
  return its ? { card, board: its } : "That card's board is gone.";
}

/** The column `typed` names on `board`, or why not. */
export function columnNamed(board: Board, typed: string): Column | string {
  return columnOf(board.columns, typed) ??
    `“${board.name}” has no column “${typed}”. Its columns: ${
      board.columns.map((c) => c.name).join(", ")
    }.`;
}

/** The board's fields, as an answer lists them. */
export const fieldsSaid = (fields: BoardField[]) => fields.map(fieldSaid).join(", ");

/**
 * What a call gives for the board's own fields, named as people name them (`{ Pages: 12 }`), by
 * their ids, each said for the answer; or why not. A choice is its option's name; a number or a
 * checkbox given as text is what it says. What doesn't fit, the Action refuses in words.
 */
export function valuesNamed(
  board: Board,
  given: GivenValues = {},
): { fields: GivenValues; said: string[] } | string {
  const fields: GivenValues = {};
  const said: string[] = [];
  for (const [typed, value] of Object.entries(given)) {
    const field = fieldOf(onBoard(board), typed);
    if (!field) {
      const has = onBoard(board);
      return `“${board.name}” has no field “${typed}”. ` +
        (has.length ? `Its fields: ${fieldsSaid(has)}.` : "It has no fields of its own.");
    }
    const meant = value === null || value === "" ? null : meantBy(field, value);
    fields[field.id] = meant;
    said.push(
      meant === null ? `${field.name} cleared` : `${field.name}: ${gist(valueSaid(field, meant))}`,
    );
  }
  return { fields, said };
}

function meantBy(field: BoardField, value: string | number | boolean) {
  const text = String(value).trim();
  if (field.type === "choice") {
    return (kept(field.options).find((o) => o.id === text) ??
      field.options?.find((o) => fold(o.name) === fold(text)))?.id ?? text;
  }
  if (field.type === "number" && /^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (field.type === "checkbox" && typeof value === "string") {
    if (["true", "yes", "done"].includes(fold(text))) return true;
    if (["false", "no"].includes(fold(text))) return false;
  }
  // A number typed where the field holds text is its text.
  return field.type === "text" && typeof value === "number" ? text : value;
}

/** Who `typed` is in the space (`me`, a name, an email), or why not. */
export function someoneNamed(typed: string, people: Someone[], agent: string): Someone | string {
  const found = whoIs(typed, people, agent);
  if ("found" in found) return found.found;
  if ("several" in found) {
    return `“${typed}” could be ${found.several.map(shown).join(" or ")}: say which.`;
  }
  return `Nobody called “${typed}” is in this space. Here: ${everyone(people)}.`;
}

/** Whether a value asks to clear a field: null, or nothing. */
export const clears = (value: unknown) =>
  value === null || value === "" || (Array.isArray(value) && !value.length) ||
  (typeof value === "string" && ["none", "nobody", "unassigned"].includes(fold(value)));

/** The board's own fields, by name. */
export type Values = Record<string, string | number | boolean | null>;

/** Another space, by its id (your context lists them). */
export type In = string;
