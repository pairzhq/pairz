/**
 * Orgs a partner brought that were deleted (`_id`: the org's id), with what
 * their payments had given it: deleting one takes its payments with it, and
 * what the partner was owed, or already paid, doesn't change by that. No name,
 * and nothing else of the org's. See `closeShares` in lib/payouts.ts.
 */
import { defineCollection } from "pairz";
import type { OrgShares } from "../lib/payouts.ts";

interface ClosedOrgFields {
  partner: string;
  // As the app said them.
  shares: OrgShares[];
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type ClosedOrg = ClosedOrgFields & { _id: string };

export default defineCollection<ClosedOrgFields>({ indexes: [["partner"]] });
