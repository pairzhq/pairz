/**
 * `billing.tier` `{}`: the model tier the org's plan gives its agents (the
 * `planTier` resource), or null: the plan it's on, or the one it would start
 * on. A plan's terms are copied when an org moves to it; terms kept from
 * before plans named a tier say what the app's plan of that name says now.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { planOf } from "../lib/standing.ts";

export default defineAction({
  description: "The model tier the org's plan gives its agents",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const set = settingsOf(ctx);
    const plan = await planOf(ctx);
    return plan?.terms.models ?? set.plans[plan?.name ?? set.start]?.models ?? null;
  },
});
