/**
 * Which of a workflow's cards are read: its work under way whole, and of each
 * finished column (its stage is done) its last, as it only ever grows and
 * shows them on top (lib/order.ts). Its older cards are read by asking
 * for more of them, always from the last, or for all (`Infinity`). People's
 * screens and agents' tools read a workflow so.
 */
import type { FindOptions } from "pairz";
import { ALL, listedAt } from "pairz/features/spaces/contract";
import type { Card, Workflow } from "../contract.ts";

/** How many of a finished column's cards are read unless more are asked for, and how many more. */
export const LATEST = 50;

/** What's read of a workflow: its cards, and the columns that have older ones still. */
export type Cards = { cards: Card[]; older: string[] };

type Asked = Pick<Workflow, "_id" | "columns">;

/**
 * What to find for a workflow's cards seen at `place` (a space's, or, for `*`, all the reader
 * sees), with the latest `latest` of each finished column.
 */
export function cardReads(
  workflow: Asked,
  place: string,
  latest = LATEST,
): { filter: Record<string, unknown>; options?: FindOptions }[] {
  // All its reader sees needs no more: a workflow is in one's Personal space or isn't.
  const on = { ...(place === ALL ? {} : listedAt(place)), workflow: workflow._id };
  if (latest === Infinity) return [{ filter: on }];
  const open = workflow.columns.filter((c) => c.stage !== "done");
  return [
    // Each column by its own value, not `$in`: PostgreSQL then finds each through the index.
    { filter: { ...on, $or: open.map((c) => ({ column: c.id })) } },
    ...workflow.columns.filter((c) => c.stage === "done").map((c) => ({
      filter: { ...on, column: c.id },
      // One more than asked for, to know whether there are older ones.
      options: { sort: { order: -1 as const }, limit: latest + 1 },
    })),
  ];
}

/** What those reads found, each in its turn, as a workflow's cards. */
export function cardsRead([open, ...finished]: Card[][], latest = LATEST): Cards {
  return {
    cards: [...open, ...finished.flatMap((cards) => cards.slice(0, latest))],
    older: finished.filter((cards) => cards.length > latest).map((cards) => cards[0].column),
  };
}

/** A count that may leave older cards out: "12", or "50+". */
export const countSaid = (n: number, more: boolean) => `${n}${more ? "+" : ""}`;
