/**
 * How much an org can still spend (`_id: "room"`): the answer to "may it?"
 * without reading the ledger. Kept in the owner's memory, so every executor
 * sees the same one and writing it commits nothing; a new owner starts
 * without it and works it out again. Each use takes its price off it.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RoomFields {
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
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Room = RoomFields & { _id: string };

export default defineCollection<RoomFields>({ durable: false });
