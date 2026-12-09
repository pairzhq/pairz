/**
 * Email sign-in's counters, for its limits: messages to an address an hour,
 * tries at an address's password, codes and links in 15 minutes, and all a
 * caller asked in 15 minutes. Each counter is one window's
 * (`<what>|<whose>@<window start>`), counting until `until` (ms), and goes
 * after it (`email.prune`). Kept in memory: gone on restart.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// A counter of the limits: the shape password sign-in's `take` counts in (see lib/limits.ts).
interface RateFields {
  /** @integer */
  count?: number;
  /** @integer */
  until: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RateFields>({ durable: false });
