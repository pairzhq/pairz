/**
 * What went out after agents' answers, beyond what they wrote (additions: a
 * carousel of trips, buttons to pay): each addition once per chat per key
 * (`<thread>:<key>`), with the answer it followed, the place it went by (`medium`), a
 * line for the model (`note`), and whether its fallback went instead
 * (`fallback`: Meta refused the carousel, its text list went). A ledger: no
 * events, and writing one again changes nothing, so a retried delivery
 * shows nothing twice. Part of its chat: who reaches the chat reads it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ShownFields {
  thread: string;
  // The chat's space.
  in?: string;
  // The addition's key: `trips:9f2a`.
  key: string;
  // The answer it went after.
  after: string;
  // How it went: `whatsapp`.
  medium: string;
  fallback?: boolean;
  // What the model is told it was: "6 trips as a carousel".
  note?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ShownFields>({
  records: true,
  indexes: [["thread"]],
});

export type AdditionShown = ShownFields & { _id: string };
