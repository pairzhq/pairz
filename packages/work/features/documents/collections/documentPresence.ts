/**
 * Who has a document open right now, and who's editing it: one entry per
 * page open (a person's two tabs are two), kept in the owner's memory only
 * (`durable: false`: no store, no events, gone on restart). Part of the
 * document, so whoever reads it sees who's there. Each
 * open page says it's still there every little while (`at`); one that
 * stops saying so is gone a minute later, even if it never said goodbye.
 */
import { defineCollection } from "pairz";

export { BEAT_MS, presenceId, STALE_MS } from "../lib/presence.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PresenceFields {
  document: string;
  // Where the document is (spaces' `placeOf`).
  in: string;
  // Who: `person:ana`.
  who: string;
  // `open`: reading it, or with nothing unsaved; `editing`: with changes not yet saved.
  state: "open" | "editing";
  // When the page last said so.
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Presence = PresenceFields & { _id: string };

export default defineCollection<PresenceFields>({ durable: false });
