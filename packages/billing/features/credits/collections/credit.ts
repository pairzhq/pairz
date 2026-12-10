/**
 * Credits an org was given or bought, in USD, appended and never changed: the
 * same `_id` again is the one already kept, so a grant that comes from
 * something (a period, a code, a payment) can't land twice. A negative amount
 * takes credits away.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CreditFields {
  kind: "trial" | "plan" | "gift" | "referral" | "purchase" | "waived" | "adjustment";
  amount: number;
  at: string;
  // The first day (UTC, `YYYY-MM-DD`) it no longer counts; none: it doesn't expire.
  expires?: string;
  // What to show for it.
  note?: string;
  // Why it was given, and who gave it: for staff.
  reason?: string;
  by?: string;
  // Taken away, what it comes out of first: a refund, of what the money bought.
  takes?: string;
  // From a test mode: it stops counting when the app goes live.
  sandbox?: boolean;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Credit = CreditFields & { _id: string };

export default defineCollection<CreditFields>({ records: true });
