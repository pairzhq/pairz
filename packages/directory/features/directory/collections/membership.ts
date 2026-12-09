/**
 * Who belongs to which org, for routing: listing someone's orgs and letting
 * them in. Their role is the org's to keep (its `*` memberships), not here.
 * `entered` is when they last went in, so signing in returns them there.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface MembershipFields {
  org: string;
  person: string;
  // The role they join with, the first time they enter (an invitation's).
  role?: string;
  entered?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Membership = MembershipFields & { _id: string };

export default defineCollection<MembershipFields>({ indexes: [["person"], ["org"]] });
