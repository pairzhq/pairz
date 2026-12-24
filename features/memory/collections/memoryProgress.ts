/** Messages each thread has shared since its last extraction. */
import { defineCollection } from "../../../runtime/mod.ts";

interface ProgressFields {
  pending: string[];
  // The org couldn't spend: how long until they're tried again (ms).
  /** @integer */
  held?: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ProgressFields>({ events: false });
