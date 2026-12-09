/**
 * Codes that link a phone (`<number>:<code>`): a person asks for one in the
 * app, sends it to the number from WhatsApp, and that phone is theirs. One
 * works once, for minutes. Each person reads their own (the app shows it,
 * and sees it go once it's used). No events: whoever reads the log can't
 * link a phone as someone else; the link is what's on the record.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface CodeFields {
  // The connected number it's for.
  number: string;
  // Six digits.
  code: string;
  // Whose phone it links.
  person: string;
  expires: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CodeFields>({
  events: false,
  indexes: [["person"]],
});

export type WhatsAppCode = CodeFields & { _id: string };
