/**
 * How much an org can still spend (`_id: "room"`): the answer to "may it?"
 * without reading what it used. Kept in the owner's memory, so every executor
 * sees the same one and writing it commits nothing; a new owner starts
 * without it and works it out again.
 *
 * What's left was worked out from what's kept when `charged`, all that was
 * heard to be charged since the owner started, was at `from`: so what's left
 * now is that, less what was charged since (`leftOf`). An event saved while
 * it's worked out may be taken off twice, never not at all, and the next
 * working-out, always done before anyone's stopped, puts it right.
 */
import { defineCollection } from "pairz";

/** What an org can still spend. */
// Its fields' comments are `//`: a doc comment would be a description its schema never had.
export type Left = {
  // Credits left, and the month's budget left (USD); `NO_LIMIT` for none.
  credits: number;
  budget: number;
  // The budget itself (USD), to say so when it's reached.
  limit?: number;
  // Below these it's running low.
  lowCredits?: number;
  lowBudget?: number;
  // Worked out again from then on: when a date changes what it should say.
  until: string;
};

interface RoomFields {
  // What was charged, as heard since the owner started (USD).
  charged?: number;
  // What was left when `charged` was at `from`; none: to be worked out.
  left?: Left & { from: number };
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Room = RoomFields & { _id: string };

export default defineCollection<RoomFields>({ durable: false });
