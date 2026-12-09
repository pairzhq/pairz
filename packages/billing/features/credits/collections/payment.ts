/**
 * Money that came in, however it came: appended, one for each thing a channel
 * collected (`_id`: `<channel>:<ref>`). What commissions and accounts read,
 * so they never need to know who collected it.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PaymentFields {
  // `manual`, `stripe`… and which account of it (a seller).
  channel: string;
  seller?: string;
  ref: string;
  // What was collected, in its currency's main unit, before tax.
  amount: number;
  currency: string;
  // USD per unit of its currency, when it isn't USD.
  rate?: number;
  // What the channel kept.
  fee?: number;
  // What it was for, and the credits it bought (USD).
  purpose: "seats" | "credits" | "contract" | "refund";
  credits?: number;
  note?: string;
  by?: string;
  // From a test mode: no real money.
  sandbox?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Payment = PaymentFields & { _id: string };

export default defineCollection<PaymentFields>({ records: true });
