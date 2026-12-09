/**
 * `billing.settle` `{}`: writes what's come due (the trial, this period's
 * credits, a waiver that ended), each day (its schedule).
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { planOf, refresh } from "../lib/standing.ts";

export default defineAction({
  description: "Writes what's come due: the trial, this period's credits, a waiver that ended",
  run: async (ctx, _input: Record<string, never>) => {
    // Nothing starts for an org until something needs it, nor with limits off.
    if (!settingsOf(ctx).enforce || !await planOf(ctx)) return {};
    await refresh(ctx, ctx.scheduled?.at ?? new Date().toISOString());
    return {};
  },
});
