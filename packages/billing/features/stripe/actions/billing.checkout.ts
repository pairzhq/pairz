/**
 * `billing.checkout`: paying, as owners and admins of an org do, in person.
 * It answers `{ url }`, a page of Stripe's: card details never reach the app.
 *
 * - `{ credits, country? }`: buy credits, once (USD);
 * - `{ plan, country? }`: subscribe to a plan, a seat each.
 *
 * What was bought lands by the webhook, not here: a person can close the page,
 * and only the webhook is signed.
 */
import { defineAction, failure, inPerson, invalid } from "pairz";
import {
  billableSeats,
  orgKind,
  partnerOf,
  type PlanTerms,
  unfit,
} from "../../credits/contract.ts";
import { stripeCall } from "../lib/api.ts";
import { unitsOf } from "../lib/money.ts";
import { fresh, orgOf, planOf, runsIt } from "../lib/pay.ts";
import { sellerFor, settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "A page where the org buys credits, or subscribes to a plan",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @exclusiveMinimum 0 */
    credits?: number;
    plan?: string;
    /**
     * @minLength 2
     * @maxLength 2
     */
    country?: string;
    // Where in the app the payment page comes back to (a path); else Billing.
    /**
     * @pattern ^/[^/\\]
     * @maxLength 200
     */
    back?: string;
  }) => {
    await runsIt(ctx);
    const org = orgOf(ctx);
    const set = settingsOf(ctx);
    const billing = ctx.resources.billing as {
      enforce?: boolean;
      plans: Record<string, PlanTerms>;
      topUpMin: number;
      topUpMax: number;
    };
    // With limits off nothing's for sale yet; staff can try it.
    if (billing.enforce === false && ctx.actor?.staff !== true) {
      throw failure("not_yet", "Nothing is charged for here yet.");
    }
    const plan = fresh(set, await planOf(ctx));
    const chosen = sellerFor(set, plan.seller, input.country);
    if (!chosen) throw failure("no_seller", "Paying isn't set up here yet.");
    const [name, seller] = chosen;
    // Credits are counted in dollars, and so is a partner's share of whatever's paid.
    if (seller.currency !== "usd" && !seller.rate && (!input.plan || await partnerOf(ctx))) {
      throw failure("no_seller", "Paying isn't set up here yet.");
    }
    const where = input.back ?? "/org?tab=billing";
    const back = (paid: string) =>
      `${set.url}${where}${where.includes("?") ? "&" : "?"}paid=${paid}`;
    const common = {
      ...(plan.customer ? { customer: plan.customer } : {}),
      client_reference_id: org,
      cancel_url: `${set.url}${where}`,
    };
    const call = (params: Record<string, unknown>) =>
      stripeCall<{ url: string }>(
        { key: seller.key, fetch: ctx.fetch },
        "POST",
        "/v1/checkout/sessions",
        {
          ...common,
          ...params,
        },
      );
    if (input.plan) {
      const terms = billing.plans[input.plan];
      const price = seller.prices[input.plan];
      if (!terms || !price) throw invalid(`The plan "${input.plan}" can't be bought here.`);
      const why = unfit(terms, orgKind(ctx));
      if (why) throw invalid(why);
      if (plan.subscription && plan.status !== "canceled") {
        throw failure("subscribed", "This org already has a subscription: manage it instead.");
      }
      // What the Billing page said it would come to: those not waived.
      const people = await ctx.as().call<number>("org.seats", {}).catch(() => 1);
      const seats = billableSeats(plan, Math.max(people, 1), new Date().toISOString());
      if (!seats) throw failure("waived", "This org's seats are waived: there's nothing to pay.");
      const metadata = { org, plan: input.plan, seller: name };
      const { url } = await call({
        mode: "subscription",
        integration_identifier: "compass_plan_qwhtzkvb",
        line_items: [{ price, quantity: seats }],
        allow_promotion_codes: true,
        metadata,
        subscription_data: { metadata },
        success_url: back("plan"),
      });
      return { url };
    }
    if (!input.credits) throw invalid("Say how many credits.");
    const credits = Math.round(input.credits * 100) / 100;
    if (credits < billing.topUpMin || credits > billing.topUpMax) {
      throw invalid(`Choose between $${billing.topUpMin} and $${billing.topUpMax}.`);
    }
    const unit = unitsOf(credits / (seller.rate ?? 1), seller.currency);
    const metadata = { org, purpose: "credits", credits: String(credits), seller: name };
    const { url } = await call({
      mode: "payment",
      integration_identifier: "compass_credits_nmrplsjd",
      line_items: [{
        quantity: 1,
        price_data: { currency: seller.currency, unit_amount: unit, product: seller.credits },
      }],
      ...(plan.customer ? {} : { customer_creation: "always" }),
      metadata,
      payment_intent_data: { metadata },
      success_url: back("credits"),
    });
    return { url };
  },
});
