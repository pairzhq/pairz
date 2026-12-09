/**
 * Password sign-in's counters, for its limits: tries at an identifier's
 * password, and all a caller asked, in 15 minutes. Each counter is one
 * window's (`<what>|<whose>@<window start>`), counting until `until` (ms),
 * and goes after it (`password.prune`). Kept in memory: gone on restart.
 * Email sign-in counts in one of its own, the same (`email_rate`).
 */
import { defineCollection } from "../../../runtime/mod.ts";

// A counter of the limits (see lib/limits.ts): sign-ins that count keep their own, this shape.
export interface RateFields {
  /** @integer */
  count?: number;
  /** @integer */
  until: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RateFields>({ durable: false });

export type Rate = RateFields & { _id: string };
