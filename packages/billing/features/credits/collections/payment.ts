/**
 * Money that came in, however it came: appended, one for each thing a channel
 * collected (`_id`: `<channel>:<ref>`). What commissions and accounts read,
 * so they never need to know who collected it.
 */
import { defineCollection } from "pairz";
import { sharesBy } from "../lib/shares.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.

// What a partner gets of a payment (lib/shares.ts), on the terms as they were.
export interface Share {
  // The partner whose link brought the org.
  partner: string;
  percent: number;
  // USD the app kept first.
  keep?: number;
  // USD; negative on a refund.
  amount: number;
  // The payment it counts from: a refund's is the one it's of, so the two are due together.
  at: string;
}

interface PaymentFields {
  // `manual`, `stripe`… and which account of it (a seller).
  channel: string;
  seller?: string;
  ref: string;
  // What was collected, in its currency's main unit, after discounts and before tax.
  amount: number;
  currency: string;
  // USD per unit of its currency, when it isn't USD.
  rate?: number;
  // What the channel kept.
  fee?: number;
  // What it was for, and the credits it bought (USD).
  purpose: "seats" | "credits" | "contract" | "refund";
  credits?: number;
  // A refund: the payment it's of (its `_id`), and which part of it went back (−1: all of it).
  of?: string;
  part?: number;
  // A dispute won: the payment that had taken the money (its `_id`).
  undoes?: string;
  // The partner's share, if one brought the org. Between the app and the partner: the org's own
  // people never see it.
  share?: Share;
  note?: string;
  by?: string;
  // From a test mode: no real money.
  sandbox?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Payment = PaymentFields & { _id: string };

export default defineCollection<PaymentFields>({
  records: true,
  queries: {
    /**
     * What this org's payments gave the partner that brought it (`OrgShares`, but whose they are),
     * for an app that adds them up org by org. The system's.
     */
    shares: {
      description: "What this org's payments gave the partner that brought it",
      run: async (payments, { before }: { before: string }) => {
        const rows = await sharesBy(
          async (pipeline) => (await payments.aggregate(pipeline)).map((row) => ({ org: "", row })),
          before,
        );
        return rows.map(({ org: _, ...shares }) => shares);
      },
    },
  },
});
