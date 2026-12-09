/**
 * What went out to WhatsApp: each part of a message, once sent
 * (`<message>:<part>`), and of what went after it (an addition,
 * `<message>:<key>:<part>`), with WhatsApp's id for it. A ledger: a retried
 * delivery sends only the parts not on it, and a reply quoting one (or a
 * tap on it) finds the message it was, and the addition.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface SentFields {
  // The chat message it was (part of), or went after.
  message: string;
  // Its chat.
  thread?: string;
  // The addition it was part of: `trips:9f2a`.
  key?: string;
  // WhatsApp's id for it.
  wamid: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<SentFields>({
  records: true,
  indexes: [["message"], ["wamid", "thread"]],
});

export type WhatsAppSent = SentFields & { _id: string };
