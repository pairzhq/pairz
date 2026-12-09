/**
 * How many messages each customer's phone sent this minute (`<number>:<phone>`),
 * for its number's `rate`. Kept in memory: gone on restart, when it matters least.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface RateFields {
  /** @integer */
  minute: number;
  /** @integer */
  count: number;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RateFields>({ durable: false });
