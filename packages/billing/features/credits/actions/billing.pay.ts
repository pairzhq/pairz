/**
 * `billing.pay`: keeps money that came in by hand, and the credits it bought,
 * by platform staff, in person. Recorded, so the log keeps who did what.
 */
import { defineAction, inPerson } from "pairz";
import { pay, type PaymentFact } from "../lib/apply.ts";
import { by, staffOnly } from "../lib/manage.ts";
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
    note?: string;
  }) => {
    staffOnly(ctx);
    await ensurePlan(ctx, new Date().toISOString());
    await pay(ctx, {
      channel: "manual",
      ...input,
      currency: input.currency.toLowerCase(),
      ...(by(ctx) ? { by: by(ctx)! } : {}),
    } as PaymentFact);
    return {};
  },
});
