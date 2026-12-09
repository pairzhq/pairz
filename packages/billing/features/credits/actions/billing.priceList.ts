/** `billing.priceList` `{}`: the price list the org's plan names, for rating (the `usage` resource). */
import { defineAction } from "pairz";
import { planOf } from "../lib/standing.ts";

export default defineAction({
  description: "The price list the org's plan names",
  record: false,
  run: async (ctx, _input: Record<string, never>) => (await planOf(ctx))?.terms.prices ?? null,
});
