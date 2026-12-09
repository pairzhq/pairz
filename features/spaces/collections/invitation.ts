/**
 * Invitations: a space's managers invite someone by email, with a role, and
 * they join once they accept, signed in with that email. Sending one says
 * nothing about whether the address has an account here: until they accept,
 * nobody but them knows. One per address and space; inviting again changes
 * it. Its managers see a space's invitations; the person sees those to their
 * email (`mine`). Every one is an event (`invitation.created`), for whatever
 * sends the email.
 */
import { defineCollection, people, personOf } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface InvitationFields {
  space: string;
  // The space's name when they were invited: what they see before they're in.
  name: string;
  // Lowercased.
  email: string;
  role: string;
  // Who invited them: `person:ana`.
  by: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<InvitationFields>({
  indexes: [["space"], ["email"]],
  queries: {
    /** The invitations to the email the person signed in with, newest first. */
    mine: {
      description: "The invitations to the email the asker signed in with, newest first",
      allow: people,
      run: async (invitations, _, ctx) => {
        // Theirs, and their agent's for them.
        const person = personOf(ctx.actor);
        if (!person) return [];
        const { email } = await ctx.call<{ email: string | null }>("person.email", { person });
        return email ? await invitations.find({ email }, { sort: { at: -1 } }) : [];
      },
    },
  },
});

export type Invitation = InvitationFields & { _id: string };
