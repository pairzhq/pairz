/**
 * Phones that wrote to a connected number, by number and WhatsApp id
 * (`<number>:<wa_id>`): whom each is linked to (`person`), once they've
 * sent the code the app gave them, and, for them, where their messages go
 * (`space`, their Personal space unless they chose another; `thread`, the
 * conversation they're in). One that isn't linked is only what's needed to
 * answer it politely, once a day, and to stop guessing codes; on an open
 * number, it's a contact (`contact`), in the chat it's in (`thread`). For
 * those the number writes to, when it last wrote (`wrote`). Each person
 * reads their own.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PhoneFields {
  // The connected number it wrote to.
  number: string;
  // Its WhatsApp id: the phone number, digits only.
  phone: string;
  // The name its WhatsApp profile shows.
  name?: string;
  // Whose phone it is, once linked.
  person?: string;
  linked?: string;
  // The space their messages go to; their Personal space without one.
  space?: string;
  // The conversation their messages go to; a new one without it.
  thread?: string;
  // On an open number, the contact it is (someone outside the org).
  contact?: string;
  // When it last wrote to the number (to the minute): the number writes to
  // it freely for Meta's 24 hours after (`WINDOW`, lib/times.ts), and past
  // them only templates reach it. Unknown (a phone that hasn't written
  // since), it's Meta that says.
  wrote?: string;
  // When it was last told how to link: once a day.
  told?: string;
  // Codes it sent that didn't match, since `since`.
  /** @integer */
  tries?: number;
  since?: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<PhoneFields>({
  indexes: [["person"], ["contact"]],
});

export type WhatsAppPhone = PhoneFields & { _id: string };
