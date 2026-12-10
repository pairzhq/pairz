/**
 * Phones a number's people blocked (`whatsapp.block`), by the number and a
 * hash of the phone (`<number>:<sha256>`): what they send goes nowhere. Kept
 * apart from the phone's own row, so erasing a contact (`contact.forget`)
 * doesn't let them in again. The phone is kept only as that hash, which is
 * unkeyed: someone holding the database could find it by trying every phone
 * number. No events.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface BlockedFields {
  number: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

// Its key: lib/blocked.ts.
export default defineCollection<BlockedFields>({ events: false });
