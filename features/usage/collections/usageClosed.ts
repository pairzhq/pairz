/**
 * The days closed: rolled up whole. Closing goes day by day from the
 * ledger's first, so they run without gaps, and each keeps how many records
 * it rolled up (a later count that differs means records came late) and
 * what by (another shape means it's closed again).
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ClosedFields {
  // Records rolled up.
  /** @integer */
  records: number;
  // Rollups made of them.
  /** @integer */
  groups: number;
  // The dimensions and units they were rolled up by (lib/totals.ts, `shapeOf`).
  shape?: string;
  // When it was closed.
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ClosedFields>({ events: false });

/** A closed day: its `_id` is the day (`2026-10-27`). */
export type ClosedDay = ClosedFields & { _id: string };
