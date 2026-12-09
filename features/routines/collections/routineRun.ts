/**
 * A routine's runs, one each time it ran (on time, or "Run now"): when, the
 * chat it posted in, and how it went: sent, failed (and why), or forbidden
 * (its maker can no longer write where it posts). In its routine's space.
 */
import { defineCollection, type Infer } from "../../../runtime/mod.ts";
import type { OUTCOME } from "../lib/routines.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RoutineRunFields {
  routine: string;
  in: string;
  // When it ran.
  at: string;
  // When it was due, for a run on time.
  due?: string;
  outcome: Infer<typeof OUTCOME>;
  // The chat it posted in, and its message there.
  thread?: string;
  message?: string;
  error?: string;
  // Something it went well despite: its chat was gone, so it started a new one.
  note?: string;
  // Who asked for it now ("Run now"), a person's id; none when time did.
  by?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RoutineRunFields>({ indexes: [["routine", "at"]] });

export type RoutineRun = RoutineRunFields & { _id: string };
