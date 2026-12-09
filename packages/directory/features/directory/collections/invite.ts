/**
 * Invitations to orgs, by email: pending until the person with that verified
 * email accepts one (or declines it). Nobody learns whether an email has an
 * account: an invitation waits either way.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface InviteFields {
  org: string;
  email: string;
  role: "admin" | "finance" | "member" | "guest";
  // Who sent it, and their name, for the invited to see.
  by: string;
  from?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Invite = InviteFields & { _id: string };

export default defineCollection<InviteFields>({ indexes: [["email"], ["org"]] });
