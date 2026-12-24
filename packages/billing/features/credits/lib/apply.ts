/**
 * What comes from outside, whoever collected it: a payment, a plan changed, a
 * period paid for. A person acting by hand and a payment provider's webhook both
 * land here, so the rest never knows the difference.
 *
 * News comes late and out of order, and an org can have had more than one
 * subscription, so news of a subscription (`of`) changes the org only while that
 * one is its own, what's older than what it knows changes nothing (`at`), and
 * one that ended (`ended`) never comes back.
 */
import { type Context, invalid, type TransactionScope } from "pairz";
import type { Credit } from "../collections/credit.ts";
import type { Payment } from "../collections/payment.ts";
import type { Plan } from "../collections/billingPlan.ts";
import { orgKind, settingsOf, unfit } from "./settings.ts";
import { partnerOf, round, shareOf } from "./shares.ts";
import { ensurePlan, forget, termsFor } from "./standing.ts";

export type PaymentFact = {
  channel: string;
  ref: string;
  seller?: string;
  amount: number;
  currency: string;
  rate?: number;
  fee?: number;
  purpose: "seats" | "credits" | "contract" | "refund";
  credits?: number;
  /** Money that moved on another payment, a refund: that one's `_id`, and which part of it (−1: all). */
  of?: string;
  part?: number;
  /** Money that came back, a dispute won: the payment that had taken it, by its `_id`. */
  undoes?: string;
  note?: string;
  by?: string;
  sandbox?: boolean;
  at?: string;
};

/** Which part of a payment (its `_id`) is still paid, whatever `but` (a payment's `_id`) took. */
export async function partLeft(
  db: TransactionScope["db"],
  of: string,
  but: string,
): Promise<number> {
  const moved = await db.collection<Payment>("payment").find({ of, _id: { $ne: but } });
  return moved.reduce((left, { part = 0 }) => left + part, 1);
}

/**
 * Money that moved on another payment, as what it changes here, or nothing: whatever's refunded
 * and disputed (after a refund, for more than was paid, or twice), a payment is taken back once,
 * and a dispute won gives back what that dispute took.
 */
async function moved(
  db: TransactionScope["db"],
  fact: PaymentFact,
  id: string,
): Promise<PaymentFact | null> {
  if (!fact.of || !fact.part) return fact;
  const took = fact.undoes
    ? await db.collection<Payment>("payment").findOne({ _id: fact.undoes })
    : undefined;
  // One kept before payments said their part goes by what the provider says.
  if (took && took.part === undefined) return fact;
  const part = fact.undoes
    ? -(took?.part ?? 0)
    : Math.max(fact.part, -Math.max(await partLeft(db, fact.of, id), 0));
  if (part === fact.part) return fact;
  const amount = round(fact.amount * part / fact.part);
  if (!amount) return null;
  return {
    ...fact,
    part,
    amount,
    ...(fact.credits ? { credits: round(fact.credits * part / fact.part) } : {}),
  };
}

/**
 * Keeps a payment, with the share of it that's a partner's, and the credits it bought (taken back,
 * for a refund). Once per `channel:ref`, and all in one commit: what's left of a payment is read in
 * the commit that takes from it, so a refund and a dispute at the same moment never both take it.
 */
export async function pay(ctx: Context, said: PaymentFact): Promise<void> {
  const at = said.at ?? new Date().toISOString();
  const id = `${said.channel}:${said.ref}`;
  // Asked of the directory, so before the commit, which holds the org's writes.
  const partner = await partnerOf(ctx);
  await ctx.as().transaction(async (tx) => {
    const fact = await moved(tx.db, said, id);
    if (!fact) return;
    const share = await shareOf(tx.db, fact, at, partner);
    await tx.db.collection<Payment>("payment").insertOne({
      ...fact,
      ...(share ? { share } : {}),
      _id: id,
      at,
    });
    if (!fact.credits) return;
    const back = fact.credits < 0;
    await tx.db.collection<Credit>("credit").insertOne({
      _id: `purchase:${id}`,
      kind: back ? "adjustment" : "purchase",
      ...(back ? { takes: "purchase" } : {}),
      amount: round(fact.credits),
      at,
      ...(fact.note ? { note: fact.note } : {}),
      ...(fact.by ? { by: fact.by } : {}),
      ...(fact.sandbox ? { sandbox: true } : {}),
    } as Credit);
  });
  await forget(ctx);
}

export type PlanFact = {
  /** One of the app's plans, or a contract's own name with its `terms`. */
  name?: string;
  terms?: Plan["terms"];
  seats?: number | null;
  channel?: string;
  seller?: string;
  customer?: string;
  /** Null: it has none now. */
  subscription?: string | null;
  /** Null: nothing to say of its payments, as on a contract. */
  status?: string | null;
  /** Where its periods start (now, when its plan changes). */
  anchor?: string;
  /** The subscription this is news of, and when it happened. */
  of?: string;
  at?: string;
  /** A subscription that has ended. */
  ended?: string;
  sandbox?: boolean;
};

/** Changes the org's plan. What it had stays until it lapses. */
export async function changePlan(ctx: Context, fact: PlanFact): Promise<void> {
  const now = new Date().toISOString();
  const plan = await ensurePlan(ctx, now);
  const plans = ctx.as().db.collection<Plan>("billingPlan");
  if (fact.ended) {
    await plans.updateOne({ _id: "plan" }, { $addToSet: { ended: fact.ended } });
  }
  const ended = new Set([...(plan.ended ?? []), ...(fact.ended ? [fact.ended] : [])]);
  // News of a subscription that isn't its own now, or one that's over, leaves it as it is.
  const elsewhere = fact.of !== undefined && fact.of !== plan.subscription;
  const back = typeof fact.subscription === "string" && ended.has(fact.subscription);
  if (elsewhere || back) {
    await forget(ctx);
    return;
  }
  const stale = !!fact.at && !!plan.statusAt && fact.at < plan.statusAt && !fact.ended;
  const named = fact.name ? termsFor(ctx, fact.name) : undefined;
  const terms = fact.terms ?? named;
  if (fact.name && !terms) throw invalid(`There's no plan "${fact.name}".`);
  // Whoever moves it, a personal org takes no team's plan, nor a team a person's.
  const why = terms && fact.name !== plan.name ? unfit(terms, orgKind(ctx)) : undefined;
  if (why) throw invalid(why);
  const moved = !!fact.name && fact.name !== plan.name;
  const unset = {
    ...(fact.seats === null ? { seats: "" } : {}),
    ...(fact.subscription === null ? { subscription: "" } : {}),
    ...(fact.status === null ? { status: "", statusAt: "" } : {}),
  };
  await plans.updateOne({ _id: "plan" }, {
    $set: {
      ...(fact.name ? { name: fact.name } : {}),
      ...(terms ? { terms } : {}),
      ...(fact.channel ? { channel: fact.channel } : {}),
      ...(fact.seller ? { seller: fact.seller } : {}),
      ...(fact.customer ? { customer: fact.customer } : {}),
      ...(fact.subscription ? { subscription: fact.subscription } : {}),
      ...(fact.status && !stale
        ? { status: fact.status, ...(fact.at ? { statusAt: fact.at } : {}) }
        : {}),
      ...(typeof fact.seats === "number" ? { seats: fact.seats } : {}),
      ...(fact.anchor || moved ? { anchor: fact.anchor ?? now } : {}),
      ...(fact.sandbox !== undefined ? { sandbox: fact.sandbox } : {}),
    },
    ...(Object.keys(unset).length ? { $unset: unset } : {}),
  });
  await forget(ctx);
}

/** A period someone paid for. */
export type PeriodFact = {
  plan: string;
  /** `YYYY-MM-DD`: its first day, and the first day its credits no longer count. */
  start: string;
  expires: string;
  seats: number;
  sandbox?: boolean;
};

/**
 * Its credits, as many as it paid for. For a plan a provider collects for, this
 * is when they come: the money first, so a card that fails gets none.
 */
export async function grantPeriod(ctx: Context, fact: PeriodFact): Promise<void> {
  const terms = settingsOf(ctx).plans[fact.plan];
  const credits = terms?.credits;
  const amount = (credits?.monthly ?? 0) + (credits?.perSeat ?? 0) * fact.seats;
  if (!amount) return;
  await ctx.as().db.collection<Credit>("credit").insertOne({
    _id: `plan:${fact.plan}:${fact.start}`,
    kind: "plan",
    amount,
    at: new Date().toISOString(),
    expires: fact.expires,
    note: terms.title,
    ...(fact.sandbox ? { sandbox: true } : {}),
  } as Credit);
  await forget(ctx);
}
