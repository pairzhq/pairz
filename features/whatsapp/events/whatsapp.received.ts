/**
 * `whatsapp.received`: someone sent a connected number a message, as its
 * webhook delivered it (signed by the Meta app). Its id is WhatsApp's
 * message id, so a delivery Meta sends again records nothing new.
 */
import { defineEvent } from "../../../runtime/mod.ts";

// What it holds (`pairz gen` writes its schema from this type), open as it always was.
type Received = {
  // The connected number (its id here).
  number: string;
  // The sender's WhatsApp id.
  from: string;
  // The name their profile shows.
  name?: string;
  // The message, as WhatsApp sent it.
  message: Record<string, unknown>;
  [field: string]: unknown;
};

export default defineEvent<Received>({
  description: "Someone sent a connected WhatsApp number a message",
});
