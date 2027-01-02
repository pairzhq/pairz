/**
 * Where cards sit in a column: each has an `order`, lowest first. Unless
 * someone says where, a card goes last. A finished column is shown from its
 * last card to its first, so what was finished last is on top; places there
 * are said as people see them (`placeIn`). A card
 * placed between two others takes the midpoint of theirs, so a move writes
 * one card; at the top or bottom, a step past the end. When a gap runs out
 * (midpoints stop fitting between two doubles), the column is numbered again
 * from the top, a step apart. Pure, so the browser places a card the way
 * the server will while a move is on its way.
 */
import type { Card, Column, Place } from "../contract.ts";

/** The distance between cards numbered afresh, and past the ends. */
export const STEP = 1024;

/** The narrowest gap a midpoint still goes in. */
const NARROWEST = 1e-6;

type Placed = Pick<Card, "_id" | "order"> & { at?: string };

/** A column's cards in the order they show: by order, then as they were made. */
export const byOrder = <C extends Placed>(cards: C[]): C[] =>
  [...cards].sort((a, b) =>
    a.order - b.order || (a.at ?? "").localeCompare(b.at ?? "") || a._id.localeCompare(b._id)
  );

type Staged = Pick<Column, "stage">;

/** A column's cards as it shows them: a finished one's from the last to the first. */
export const shownIn = <C extends Placed>(column: Staged, cards: C[]): C[] =>
  column.stage === "done" ? byOrder(cards).reverse() : byOrder(cards);

/** Where a card shows in a column when nobody says: on top of a finished one, else at its bottom. */
export const usual = (column: Staged): "top" | "bottom" =>
  column.stage === "done" ? "top" : "bottom";

/** A place as the column shows it, in its cards' own order. */
export function placeIn(column: Staged, place: Place): Place {
  if (column.stage !== "done") return place;
  if ("at" in place) return { at: place.at === "top" ? "bottom" : "top" };
  return "before" in place ? { after: place.before } : { before: place.after };
}

const finite = (order: number) => Number.isFinite(order) ? order : undefined;

/** The order between two neighbours' (`above` and `below`, either missing at an end), if one fits. */
export function between(above?: number, below?: number): number | undefined {
  if (above === undefined && below === undefined) return STEP;
  if (above === undefined) return finite(below! - STEP);
  if (below === undefined) return finite(above + STEP);
  const mid = above + (below - above) / 2;
  return below - above > NARROWEST && mid > above && mid < below ? mid : undefined;
}

/** Where `place` puts a card among the others of its column (in their order, without it). */
export function indexOf(others: Pick<Card, "_id">[], place?: Place): number {
  if (!place || ("at" in place && place.at === "bottom")) return others.length;
  if ("at" in place) return 0;
  const id = "before" in place ? place.before : place.after;
  const found = others.findIndex((c) => c._id === id);
  if (found < 0) return others.length;
  return "before" in place ? found : found + 1;
}

/**
 * A card's order at `index` among `others` (in their order, without it), and
 * the others' new orders when there was no room and the column was numbered
 * again (`renumbered`: only those that change).
 */
export function orderAt(
  others: Placed[],
  index: number,
): { order: number; renumbered: Record<string, number> } {
  const at = Math.max(0, Math.min(index, others.length));
  const order = between(others[at - 1]?.order, others[at]?.order);
  if (order !== undefined) return { order, renumbered: {} };
  const renumbered: Record<string, number> = {};
  others.forEach((card, i) => {
    const fresh = (i < at ? i + 1 : i + 2) * STEP;
    if (card.order !== fresh) renumbered[card._id] = fresh;
  });
  return { order: (at + 1) * STEP, renumbered };
}
