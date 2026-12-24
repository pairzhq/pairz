/**
 * `billing.pay`: keeps money that came in by hand, and the credits it bought,
 * by platform staff, in person. Recorded, so the log keeps who did what. Money
 * given back on a payment names it (`of`, its `_id`), with a negative amount,
 * and takes back that part of its partner's share. For an org a partner
 * brought, money that isn't dollars needs its `rate`.
 */
import { defineAction, inPerson, invalid } from "pairz";
import type { Payment } from "../collections/payment.ts";
import { partLeft, pay, type PaymentFact } from "../lib/apply.ts";
import { by, staffOnly } from "../lib/manage.ts";
import { partnerOf } from "../lib/shares.ts";
import { ensurePlan } from "../lib/standing.ts";

export default defineAction({
  description: "Keeps money that came in by hand, and the credits it bought",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    ref: string;
    amount: number;
    /**
     * @minLength 3
     * @maxLength 3
     */
    currency: string;
    /** @exclusiveMinimum 0 */
    rate?: number;
    /** @minimum 0 */
    fee?: number;
    purpose: "seats" | "credits" | "contract" | "refund";
    credits?: number;
    of?: string;
    note?: string;
  }) => {
    staffOnly(ctx);
    const currency = input.currency.toLowerCase();
    let part: number | undefined;
    let sandbox: true | undefined;
    if (input.of) {
      const paid = await ctx.as().db.collection<Payment>("payment").findOne({ _id: input.of });
      if (!paid) throw invalid(`There's no payment "${input.of}".`);
      const back = paid.of !== undefined || !(paid.amount > 0);
      if (input.purpose !== "refund" || paid.currency !== currency || back) {
        throw invalid("Only a refund is of another payment, in the money it was paid in.");
      }
      if (!(input.amount < 0 && input.amount >= -paid.amount)) {
        throw invalid("A refund is a negative amount, no more than was paid.");
      }
      part = input.amount / paid.amount;
      const left = await partLeft(ctx.as().db, input.of, `manual:${input.ref}`);
      if (-part > left + 1e-9) {
        throw invalid("That's more than what's left of the payment: some of it went back already.");
      }
      if (paid.sandbox) sandbox = true;
    } else if (currency !== "usd" && !input.rate && await partnerOf(ctx)) {
      throw invalid("Say the rate: a partner brought this org, and its share is in dollars.");
    }
    await ensurePlan(ctx, new Date().toISOString());
    await pay(ctx, {
      channel: "manual",
      ...input,
      currency,
      ...(part !== undefined ? { part } : {}),
      ...(sandbox ? { sandbox } : {}),
      ...(by(ctx) ? { by: by(ctx)! } : {}),
    } as PaymentFact);
    return {};
  },
});
