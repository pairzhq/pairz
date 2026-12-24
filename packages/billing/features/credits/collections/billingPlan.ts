/**
 * The org's plan (one document, `_id: "plan"`): what it's on, on what terms,
 * since when, and anything waived. The terms are copied here, so a contract
 * is a record like any other, and changing a plan's list doesn't change what
 * an org agreed to. This, not a payment provider, says what an org has.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.

// Usage or seats not charged: from when, until when (ISO; none: until lifted), why, by whom.
interface Waiver {
  from: string;
  until?: string;
  reason: string;
  by?: string;
  // Open: it may hold other fields.
  [field: string]: unknown;
}

interface SeatsWaiver extends Waiver {
  // Whose; none: every seat.
  people?: string[];
}

interface PlanFields {
  // Which of the app's plans it came from, or the contract's own name.
  name: string;
  terms: {
    title: string;
    // What a seat pays each period.
    seat?: { price: number; currency: string; [field: string]: unknown };
    // Credits (USD): once ever, and each period, flat and per seat.
    credits?: { once?: number; monthly?: number; perSeat?: number; [field: string]: unknown };
    // The price list that applies (`resources.priceLists`); none: the app's.
    prices?: string;
    // The month's limit it starts with, flat and per seat; none: the app's.
    budget?: { monthly?: number; perSeat?: number; [field: string]: unknown };
    // Which orgs may be on it (`personal`, `team`); none: any.
    for?: "personal" | "team";
    // The model tier its agents use while the org hasn't chosen one.
    models?: string;
    [field: string]: unknown;
  };
  // A fixed number of seats (a contract's); none: the org's people, guests apart.
  seats?: number;
  // From when its usage counts against its credits.
  since: string;
  // Whether that clock has started: not while limits are off.
  counting?: boolean;
  // Where its periods start: the same day each month.
  anchor: string;
  // Who collects for it (`manual`, `stripe`…), which of its accounts, and what it's called there.
  channel?: string;
  seller?: string;
  customer?: string;
  subscription?: string;
  // How its payments stand, as its channel last said: `active`, `past_due`, `canceled`.
  status?: string;
  // When its channel said so: anything older is out of date.
  statusAt?: string;
  // Subscriptions that have ended: news of them, however late, doesn't bring them back.
  ended?: string[];
  // Its customer and subscription are from a test mode, so going live forgets them.
  sandbox?: boolean;
  // The month's limit (USD); absent: the app's default; null: none.
  budget?: number | null;
  // Its usage or seats, not charged. Usage is recorded all the same.
  waived?: { usage?: Waiver; seats?: SeatsWaiver; [field: string]: unknown };
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Plan = PlanFields & { _id: string };

export default defineCollection<PlanFields>({});
