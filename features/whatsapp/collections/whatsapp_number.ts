/**
 * WhatsApp Business numbers connected to the app, each in a space (an
 * org's, a team's): its members see it and link their phones to it; those
 * who manage the space connect and disconnect it, and may open it to anyone
 * (`open`: a customer line, whose strangers are contacts, answered by
 * `agent`). What Meta knows it by (its phone number id) and as (the number
 * shown, the business's name). Its credentials aren't here: they're in
 * `whatsapp_secret`, which nothing outside reads and no event carries.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface WhatsAppNumberFields {
  // The space it's connected to.
  in: string;
  // Meta's id for it (the phone number id), which messages to it name.
  phoneId: string;
  // The number as people dial it: "+1 555-0100".
  phone: string;
  // The business's name, as Meta verified it.
  name?: string;
  // Where the app is (what people open to link their phone).
  url?: string;
  // Who connected it: `person:ana`.
  by?: string;
  // What went wrong last talking to Meta (its token refused, say), until it works again.
  problem?: string;
  // Open to anyone: a customer line. Strangers who write are contacts, each in a chat.
  open?: boolean;
  // Who answers its customers: an agent of its space (else the space's default responder).
  agent?: string;
  // Hours of quiet after which a customer's next message starts a new chat (`GAP`, lib/times.ts).
  gap?: number;
  // Messages a customer may send a minute (20): more go unanswered.
  /** @integer */
  rate?: number;
  // Seconds a customer may write on before the agent answers (`QUIET`, up to 30; 0: at once): a
  // burst of short messages gets one answer.
  quiet?: number;
  // What customers are told in, when their message can't go on: `en`, `pt`.
  language?: "en" | "pt";
  // The template that goes in a message's place once Meta's 24 hours since the phone last wrote
  // are past: one the app declares (`whatsappTemplates`), its parameters saying `{name}` and
  // `{text}` where the phone's WhatsApp name and the message's words go. Without it, that message
  // stays in the app (`window_closed`).
  fallback?: {
    template: string;
    params?: string[] | Record<string, string>;
    components?: Record<string, unknown>[];
    [field: string]: unknown;
  };
  // The app's own line (its settings'): kept as they say, changed only there.
  declared?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<WhatsAppNumberFields>({ indexes: [["phoneId"]] });

export type WhatsAppNumber = WhatsAppNumberFields & { _id: string };
