/**
 * Platform staff, by verified email: they enter any org, reaching all of it,
 * and what they do there is on its record as theirs. The `directory`
 * resource's `staff` list seeds them.
 */
import { defineCollection } from "pairz";

interface StaffFields {
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Staff = StaffFields & { _id: string };

export default defineCollection<StaffFields>({});
