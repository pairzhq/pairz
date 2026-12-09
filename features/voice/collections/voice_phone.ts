/**
 * Numbers that called a line, by line and number (`<line>:+5511…`): the
 * contact each caller is, and the chat they're in, so calling back goes on
 * where they were (until the line's `gap`). A caller whose number Twilio
 * doesn't give (hidden) is a new contact each call, and isn't here. No
 * events; nothing outside reads it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface PhoneFields {
  line: string;
  phone: string;
  contact: string;
  // The chat their calls go to; a new one past the line's gap.
  thread?: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<PhoneFields>({
  events: false,
  private: ["phone"],
  indexes: [["contact"]],
});

export type VoicePhone = PhoneFields & { _id: string };
