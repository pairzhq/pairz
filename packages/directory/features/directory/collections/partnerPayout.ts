/**
 * What partners were paid, or are about to be: one for a partner and a month
 * (`_id`: `<partner>:<month>`), made when staff approve it, with exactly the
 * amount and the account they approved. Its id is the key its provider gets,
 * so it's paid once. What's owed isn't here: it's worked out (lib/payouts.ts).
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PartnerPayoutFields {
  partner: string;
  // `YYYY-MM`.
  month: string;
  // USD, in whole cents.
  amount: number;
  // `approved`: to be sent; `sending`: its provider has it; `paid`; `failed`: it never went;
  // `returned`: it came back. A failed or returned one is owed again.
  state: "approved" | "sending" | "paid" | "failed" | "returned";
  // Which adapter pays it, the partner's account there, and where in it; none: staff, by hand.
  adapter?: string;
  account?: string;
  to?: string;
  // The provider's id for it, or what staff say of one they paid.
  ref?: string;
  // Why it failed, came back, or isn't sent yet.
  why?: string;
  // The staff member who approved it, and when; when it was sent, and last heard of.
  by: string;
  at: string;
  sent?: string;
  heard?: string;
  // From a test mode: no real money.
  sandbox?: true;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type PartnerPayout = PartnerPayoutFields & { _id: string };

export default defineCollection<PartnerPayoutFields>({
  indexes: [["partner", "month"], ["state"]],
});
