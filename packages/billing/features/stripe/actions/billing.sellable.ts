/**
 * `billing.sellable` `{}`: the plans the org's seller has a price for, so the
 * Billing page offers only those (credits' `pay.sellable`).
 */
import { defineAction } from "pairz";
import type { Plan } from "../../../credits/contract.ts";
import { fresh } from "../lib/pay.ts";
import { sellerFor, settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "The plans the org's seller can sell it",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const set = settingsOf(ctx);
    // As checkout would choose: the seller it pays already, else the app's.
    const had = await ctx.as().db.collection<Plan>("billingPlan").findOne({ _id: "plan" });
    const chosen = sellerFor(set, had ? fresh(set, had).seller : undefined);
    return chosen ? Object.keys(chosen[1].prices) : [];
  },
});
