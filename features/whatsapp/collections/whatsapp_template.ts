/**
 * Templates said in WhatsApp chats (`whatsapp.template`), by the chat
 * message that says them: what goes to the phone in that message's place
 * (Meta's name and language for it, and its components, its parameters
 * filled), as it was when it was said. Written before the message, so the
 * message's delivery finds it. No events (the message is what's on the
 * record), and nothing outside reads it; it's erased with its contact.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface TemplatedFields {
  // Its chat.
  thread: string;
  // The app's name for it (`whatsappTemplates`).
  template: string;
  // Meta's name for it, and its language.
  name: string;
  language: string;
  // As the Graph API takes them: its body's parameters, a header's, a button's.
  components?: Record<string, unknown>[];
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<TemplatedFields>({
  events: false,
  indexes: [["thread"]],
});

export type WhatsAppTemplated = TemplatedFields & { _id: string };
