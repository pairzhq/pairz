/**
 * Conversations that happen on WhatsApp, by thread id: the number and phone
 * they're with, and whose phone it is: a person's, or a contact's (a
 * customer on an open number). What's said there to them (by agents, the
 * app or the space's people) goes out to the phone, even after they've moved
 * on to a new conversation. Each person reads their own.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface ThreadFields {
  number: string;
  // The phone's WhatsApp id.
  phone: string;
  person?: string;
  contact?: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ThreadFields>({
  indexes: [["contact"]],
});

export type WhatsAppThread = ThreadFields & { _id: string };
