/**
 * The contacts feature's contract: what other features and apps may import:
 * the shape of a contact, how one shows as an actor (`contact:<id>`, a
 * message's `from`), whose work an actor's is (`contactOf(event.actor)`:
 * the contact's id, also for the agent working for them). They reach the rest by name:
 * its collection (`contact`, and its `names` query), its Actions (`contact.start`,
 * `contact.chat`, `contact.forget`) and the event its record's erasure is
 * (`contact.deleted`).
 */
import { type Actor, principalOf } from "../../runtime/mod.ts";

export type { Contact } from "./collections/contact.ts";

/** How a contact shows as an actor, in a message's `from` and among names. */
export const CONTACT = "contact:";

/**
 * The contact whose work this is, if it's a contact's: an event's actor, a
 * turn's (an agent working for them), a tool's. Undefined for a person's
 * work, or the system's.
 */
export function contactOf(actor: Actor | undefined): string | undefined {
  const principal = principalOf(actor);
  return principal?.kind === "contact" ? principal.id : undefined;
}
