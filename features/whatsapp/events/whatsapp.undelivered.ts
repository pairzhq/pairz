/**
 * `whatsapp.undelivered`: Meta took a message the number sent and then
 * couldn't deliver it (a failed status on its webhook: a picture it couldn't
 * fetch, say). Its id is WhatsApp's message id, so a status Meta sends again
 * records nothing new.
 */
import { defineEvent, type Json } from "../../../runtime/mod.ts";

// What it holds (`pairz gen` writes its schema from this type), open as it always was.
type Undelivered = {
  // The connected number (its id here).
  number: string;
  // WhatsApp's id for what was sent.
  wamid: string;
  // Whom it was to (their WhatsApp id).
  to: string;
  // What Meta said went wrong.
  errors?: Json[];
  [field: string]: unknown;
};

export default defineEvent<Undelivered>({
  description: "A message a connected WhatsApp number sent wasn't delivered",
});
