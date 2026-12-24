/**
 * Orgs a partner brought that were deleted (`_id`: the org's id), with what
 * their payments had given it: deleting one takes its payments with it, and
 * what the partner was owed, or already paid, doesn't change by that. No name,
 * and nothing else of the org's. See `closeShares` in lib/payouts.ts.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ClosedOrgFields {
  partner: string;
  // USD, each due from `at` on as a payment of then is.
  shares: { amount: number; at: string; sandbox?: true }[];
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type ClosedOrg = ClosedOrgFields & { _id: string };

export default defineCollection<ClosedOrgFields>({ indexes: [["partner"]] });
