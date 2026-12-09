/**
 * Gift codes: credits waiting to be claimed into an org, which may not exist
 * yet. Kept here because they aren't any org's until someone claims one. Only a
 * code's hash is kept (`_id`), and the code is shown once. A purchase made
 * outside the app can wait the same way.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CreditCodeFields {
  // USD, and the first day the credits no longer count (`YYYY-MM-DD`); none: they don't lapse.
  amount: number;
  expires?: string;
  // The last moment it can be claimed; none: until it is.
  until?: string;
  // What it's for, as the credits will say.
  note?: string;
  by: string;
  at: string;
  // Who took it, and when; or that it was taken back.
  org?: string;
  person?: string;
  claimed?: string;
  revoked?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type CreditCode = CreditCodeFields & { _id: string };

export default defineCollection<CreditCodeFields>({});
