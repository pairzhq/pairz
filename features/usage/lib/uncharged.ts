/**
 * What was used that cost something and nobody was charged for: a price of 0
 * on a use with a cost, whatever set it (a price rule, a price of the app's).
 * Not a use on the org's own key, which costs the app nothing, nor a
 * correction: a use given back was charged for when it was made.
 */
import { type Filter, matches, type ReadContext, type UsageEntry } from "../../../runtime/mod.ts";
import type { ClosedDay } from "../collections/usageClosed.ts";
import { addDays, dayOf, firstWholeDay } from "./days.ts";
import { round } from "./rate.ts";
import { type Rollups, shapeOf } from "./totals.ts";

/** The uses nobody was charged for, as a filter on entries. */
export const UNCHARGED: Filter = {
  price: 0,
  cost: { $gt: 0 },
  corrects: { $exists: false },
};

/** What an event's uses cost that nobody was charged for (USD). */
export const unchargedIn = (entries: readonly UsageEntry[]): number =>
  entries.reduce((sum, entry) => matches(entry, UNCHARGED) ? sum + entry.cost! : sum, 0);

/**
 * What uses nobody was charged for cost since `from` (USD): whole closed days
 * as they were closed, the rest from the events.
 */
export async function unchargedSince(
  db: ReadContext["db"],
  rollups: Rollups,
  from: string,
): Promise<number> {
  const summed = async (at: Filter) => {
    const [all] = await db.collection("usage").aggregate<{ cost?: number }>([
      { $match: { ...UNCHARGED, at } },
      { $group: { _id: null, cost: { $sum: "$cost" } } },
    ]);
    return all?.cost ?? 0;
  };
  const first = firstWholeDay(from) ?? dayOf(from);
  const closed = await db.collection<ClosedDay>("usageClosed").find(
    { _id: { $gte: first } },
    { sort: { _id: 1 } },
  );
  // They run without gaps; one closed in another shape doesn't say what wasn't charged for.
  const shape = shapeOf(rollups);
  if (!closed.length || closed.some((day) => day.shape !== shape)) {
    return round(await summed({ $gte: from }));
  }
  const [before, after] = await Promise.all([
    // What of its first day `from` leaves, and any day before the first one closed.
    from < closed[0]._id ? summed({ $gte: from, $lt: closed[0]._id }) : 0,
    summed({ $gte: addDays(closed.at(-1)!._id, 1) }),
  ]);
  return round(before + after + closed.reduce((sum, day) => sum + (day.uncharged ?? 0), 0));
}
