/**
 * The web lines' counters, for their `limits`: new visitors an hour from
 * each network; a visitor's messages a minute and a day, each of its
 * networks', the line's a minute (and its newcomers'); new visitors who
 * speak, an hour, on the line and from each network; and what the line's
 * visitors' turns were charged today (`spent`, for its `budget`, with what's
 * held for messages let in, `holds`), and the most one call cost lately. Each
 * counter is one window's (`<line>|<what>@<window start>`), counting until
 * `until` (ms), and goes after it (`contact.prune`). Networks are counted by
 * their tags (HMACs), never as they are. Kept in memory: gone on restart,
 * when it matters least.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RateFields {
  /** @integer */
  until: number;
  /** @integer */
  count?: number;
  // What was charged in the window (a line's budget's); for a line's cost, one call's.
  spent?: number;
  // A line's budget's day: what's held for messages let in, by visitor (see lib/budget.ts).
  holds?: Record<string, {
    amount: number;
    /** @integer */
    until: number;
    [field: string]: unknown;
  }>;
  // Why the day is closed: use nothing priced (its model).
  closed?: string;
  // Its version: each change applies only to the day as it was read.
  /** @integer */
  v?: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RateFields>({ durable: false });

export type Rate = RateFields & { _id: string };
