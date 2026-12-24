/**
 * Events' usage as a SQL store reads it (runtime/usage-rows.ts): `sys.usage`
 * is a FROM of its own, a row an entry, and the filters, sorts and totals
 * over it are the ones documents get, on the same `doc` column.
 *
 * `doc` holds the entry as the event does. A row's `_id` and `event`, which
 * the entry doesn't have, are put into it only for a read that asks about
 * them: that writes the entry's JSON again, and doubled a month's totals.
 * What's read out has them anyway, from columns beside it.
 */
import type { Doc } from "../../../runtime/store.ts";
import type { Scalars } from "./filter.ts";

/** An entry's time is always a string (`stamped`): compared and sorted as one, plainly. */
export const USAGE_SCALARS: Scalars = new Map([["at", "string"]]);

const OWN = /"\$?(_id|event)[."]/;

/** Whether a read (its filter, its sort, its group) may ask about a row's `_id` or `event`. */
export const asksOwn = (...read: unknown[]): boolean => OWN.test(JSON.stringify(read));

/** An entry read out as its document. */
export const usageDoc = (id: unknown, event: unknown, entry: Record<string, unknown>): Doc => ({
  ...entry,
  _id: String(id),
  event: String(event),
});
