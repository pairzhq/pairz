/**
 * Which of a person's tabs show the app right now (`<person>:<tab>`): each
 * says so when it shows or hides, and again every half minute while it
 * shows. Kept in memory only: it's live, and a restart forgets it, as a
 * closed tab is forgotten after a minute and a half. Nobody reads it but the
 * feature, which sends nothing to someone looking.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface LookingFields {
  person: string;
  visible: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<LookingFields>({ durable: false });

export type LookingDoc = { _id: string; person: string; visible: boolean; at: string };
