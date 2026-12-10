/**
 * Chats an agent is answering on WhatsApp, by thread: the message it's
 * answering (WhatsApp's id) and when it came, so "typing…" shows again while
 * the agent works on (WhatsApp hides it after 25 seconds), until something
 * goes back to them (actions/whatsapp.typing.ts). Kept in memory: gone on restart, when
 * it matters least.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface TypingFields {
  number: string;
  // The message being answered.
  wamid: string;
  // When it came.
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<TypingFields>({ durable: false });

export type WhatsAppTyping = TypingFields & { _id: string };
