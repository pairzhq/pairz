/**
 * What Stripe says, as what the app keeps. Whichever account it comes from:
 * a signature checked, then an event read as a fact for `billing.apply`, which
 * knows nothing of Stripe. Pure, apart from the clock and the crypto.
 */
import type { PaymentFact, PeriodFact, PlanFact } from "../../credits/contract.ts";

const TOLERANCE_SECONDS = 300;

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let differs = 0;
  for (let i = 0; i < a.length; i++) differs |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return differs === 0;
};

/** `Stripe-Signature`, checked against the raw body: from this account, and recent. */
export async function verified(
  secret: string,
  payload: string,
  header: string | null,
  now = Date.now(),
): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((part) => part.split("=") as [string, string]);
  const at = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!at || !signatures.length) return false;
  if (Math.abs(now / 1000 - Number(at)) > TOLERANCE_SECONDS) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = hex(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${at}.${payload}`)),
  );
  return signatures.some((signature) => same(signature, signed));
}

/** The events acted on: subscribe a webhook to these. */
export const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.funds_withdrawn",
  "charge.dispute.funds_reinstated",
  "charge.dispute.closed",
];

/** What an event comes to for an org: facts for `billing.apply`; nothing when it isn't ours. */
export type Fact = { org: string; plan?: PlanFact; payment?: PaymentFact; period?: PeriodFact };

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

const idOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : (value as { id?: string } | null)?.id;

const main = (minor: number, currency: string) => // Currencies without cents are few, and none of this app's sellers charges in one.
(void currency, minor / 100);

/** An invoice's subscription and its metadata, wherever this API version puts them. */
const ofInvoice = (invoice: Any) => {
  const details = invoice.parent?.subscription_details ?? invoice.subscription_details ?? {};
  return {
    subscription: idOf(details.subscription ?? invoice.subscription),
    metadata: (details.metadata ?? {}) as Record<string, string>,
  };
};

const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

/** A period's credits last a day past its end: its renewal's invoice comes hours into that day. */
const dayAfter = (seconds: number) => day(seconds + 86400);

/**
 * What an invoice paid for, when it's a period of a plan: as many seats as it
 * charged for. Those added midway pay a part, and get their credits from the next.
 */
function periodOfInvoice(invoice: Any, plan: string | undefined): PeriodFact | undefined {
  if (!plan) return undefined;
  if (
    invoice.billing_reason !== "subscription_create" &&
    invoice.billing_reason !== "subscription_cycle"
  ) return undefined;
  const line = (invoice.lines?.data ?? []).find((l: Any) => l.quantity && l.period);
  if (!line) return undefined;
  return {
    plan,
    start: day(line.period.start),
    expires: dayAfter(line.period.end),
    seats: line.quantity,
    ...(invoice.livemode === false ? { sandbox: true } : {}),
  };
}

/** An invoice's or a checkout's total and the tax in it (minor units), wherever its version says. */
const taxOf = (invoice: Any): number =>
  typeof invoice.total_excluding_tax === "number"
    ? invoice.total - invoice.total_excluding_tax
    : (invoice.total_taxes ?? []).reduce((sum: number, t: Any) => sum + t.amount, 0);

/**
 * How much of some money (minor units) isn't tax, when `tax` of `total` is: what's kept of a
 * payment, and of a refund of a part of it.
 */
const beforeTax = (money: number, total: number | undefined, tax: number): number =>
  total ? Math.round(money * (total - tax) / total) : money;

/**
 * What an invoice took, before tax and after its discounts: not its `subtotal`, which a coupon
 * comes off later, nor what the customer's balance with the seller paid.
 */
const invoiceTook = (invoice: Any, money: number): number =>
  beforeTax(money, invoice.total, taxOf(invoice));

/** What a checkout took, or part of it, before tax and after its discounts. */
const checkoutTook = (session: Any, money: number): number =>
  beforeTax(money, session.amount_total, session.total_details?.amount_tax ?? 0);

/** Money that went back on a charge (negative), or came back on it, as an event says. */
export type Moved = {
  charge: Any;
  amount: number;
  ref: string;
  note: string;
  /** Money that came back: the `ref` it had gone by. */
  undoes?: string;
};

/**
 * The money an event moved on a charge already paid, when it moved any: a refund (each its own,
 * by what's refunded so far), a dispute, which holds the money until it's decided, and one won,
 * even after it was lost, which gives it back; one lost moves nothing more. A bank only asking (an
 * inquiry, a status that starts `warning`) holds nothing yet: `funds_withdrawn` comes if it does,
 * and refunding the charge is how most end. What's both refunded and disputed is taken back once,
 * as the org keeps it (`pay`, credits' lib/apply.ts).
 */
export function movedBy(
  event: { type: string; data: { object: Any; previous_attributes?: Any } },
): (Omit<Moved, "charge"> & { charge: string | Any }) | null {
  const object = event.data.object;
  switch (event.type) {
    case "charge.refunded": {
      const amount = (event.data.previous_attributes?.amount_refunded ?? 0) -
        object.amount_refunded;
      const ref = `refund:${object.id}:${object.amount_refunded}`;
      return amount ? { charge: object, amount, ref, note: "Refunded" } : null;
    }
    case "charge.dispute.created":
    case "charge.dispute.funds_withdrawn":
      return String(object.status ?? "").startsWith("warning") ? null : {
        charge: object.charge,
        amount: -object.amount,
        ref: `dispute:${object.id}`,
        note: "Disputed",
      };
    case "charge.dispute.funds_reinstated":
    case "charge.dispute.closed":
      return object.status === "won"
        ? {
          charge: object.charge,
          amount: object.amount,
          ref: `dispute-won:${object.id}`,
          undoes: `dispute:${object.id}`,
          note: "Dispute won",
        }
        : null;
    default:
      return null;
  }
}

/** What a charge had paid for, as Stripe has it: a plan's invoice, or a checkout of credits. */
export type Paid = { invoice?: Any; session?: Any };

/**
 * Money moved on a charge, as a payment of its own: what it is of the payment it moves (`of`, and
 * which `part` of it), before tax as that was. Credits bought go or come back in proportion, by
 * the charge's own metadata. A plan's stay as they are: they lapse with its period, and staff may
 * take them away (`billing.grant`).
 */
export function factOfMoved(
  { charge, amount, ref, note, undoes }: Moved,
  { invoice, session }: Paid,
  seller: { name: string; rate?: number },
): Fact | null {
  const metadata = invoice ? ofInvoice(invoice).metadata : charge.metadata ?? {};
  if (!metadata.org || (metadata.seller && metadata.seller !== seller.name)) return null;
  const all = invoice ? invoice.amount_paid : charge.amount;
  const part = all ? amount / all : undefined;
  const credits = invoice ? 0 : Number(metadata.credits ?? 0);
  const paid = invoice ?? session;
  // With no payment to count both against, only the dispute takes what's refunded too.
  if (!paid && charge.disputed && ref.startsWith("refund:")) return null;
  const took = invoice
    ? invoiceTook(invoice, amount)
    : session
    ? checkoutTook(session, amount)
    : amount;
  return {
    org: metadata.org,
    payment: {
      channel: "stripe",
      seller: seller.name,
      ref,
      amount: main(took, charge.currency),
      currency: charge.currency,
      ...(seller.rate ? { rate: seller.rate } : {}),
      purpose: "refund",
      ...(paid && part ? { of: `stripe:${paid.id}`, part } : {}),
      ...(undoes ? { undoes: `stripe:${undoes}` } : {}),
      ...(credits && part ? { credits: Math.round(credits * part * 1e8) / 1e8 } : {}),
      note,
      ...(charge.livemode === false ? { sandbox: true } : {}),
    },
  };
}

export function factOf(
  event: {
    id: string;
    type: string;
    created?: number;
    livemode?: boolean;
    data: { object: Any; previous_attributes?: Any };
  },
  seller: { name: string; rate?: number },
  /** The plan an org goes back to when its subscription ends. */
  start: string,
): Fact | null {
  const object = event.data.object;
  const at = event.created ? new Date(event.created * 1000).toISOString() : undefined;
  const when = at ? { at } : {};
  const test = event.livemode === false ? { sandbox: true } : {};
  const ours = (metadata: Record<string, string> | undefined) =>
    !!metadata?.org && (!metadata.seller || metadata.seller === seller.name);
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      // An async method (Pix, a transfer) can complete unpaid: its money comes with the second.
      if (object.payment_status !== "paid" && object.payment_status !== "no_payment_required") {
        return null;
      }
      if (!ours(object.metadata)) return null;
      const org = object.metadata.org;
      const customer = idOf(object.customer);
      if (object.mode === "subscription") {
        return {
          org,
          plan: {
            name: object.metadata.plan,
            channel: "stripe",
            seller: seller.name,
            ...(customer ? { customer } : {}),
            ...(idOf(object.subscription) ? { subscription: idOf(object.subscription)! } : {}),
            status: "active",
            ...when,
            sandbox: event.livemode === false,
          },
        };
      }
      return {
        org,
        ...(customer
          ? { plan: { customer, seller: seller.name, sandbox: event.livemode === false } }
          : {}),
        payment: {
          channel: "stripe",
          seller: seller.name,
          ref: object.id,
          amount: main(checkoutTook(object, object.amount_total ?? 0), object.currency),
          currency: object.currency,
          ...(seller.rate ? { rate: seller.rate } : {}),
          purpose: "credits",
          credits: Number(object.metadata.credits ?? 0),
          ...test,
        },
      };
    }
    case "invoice.paid": {
      const { metadata, subscription } = ofInvoice(object);
      if (!ours(metadata)) return null;
      const period = periodOfInvoice(object, metadata.plan);
      return {
        org: metadata.org,
        ...(subscription ? { plan: { of: subscription, status: "active", ...when } } : {}),
        ...(period ? { period } : {}),
        ...(object.amount_paid
          ? {
            payment: {
              channel: "stripe",
              seller: seller.name,
              ref: object.id,
              amount: main(invoiceTook(object, object.amount_paid), object.currency),
              currency: object.currency,
              ...(seller.rate ? { rate: seller.rate } : {}),
              purpose: "seats" as const,
              ...test,
            },
          }
          : {}),
      };
    }
    case "invoice.payment_failed": {
      const { metadata, subscription } = ofInvoice(object);
      return ours(metadata) && subscription
        ? { org: metadata.org, plan: { of: subscription, status: "past_due", ...when } }
        : null;
    }
    case "customer.subscription.updated":
      return ours(object.metadata)
        ? { org: object.metadata.org, plan: { of: object.id, status: object.status, ...when } }
        : null;
    case "customer.subscription.deleted":
      return ours(object.metadata)
        ? {
          org: object.metadata.org,
          plan: {
            of: object.id,
            ended: object.id,
            name: start,
            status: "canceled",
            subscription: null,
            ...when,
          },
        }
        : null;
    default:
      return null;
  }
}
