/** Messages each thread has shared since its last extraction. */
import { defineCollection } from "../../../runtime/mod.ts";

interface ProgressFields {
  pending: string[];
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ProgressFields>({ events: false });
