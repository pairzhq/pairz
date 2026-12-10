/**
 * What changing what an org has shares: who may (platform staff; the org's
 * owners and admins), who did it, and the org's plan.
 */
import { type Context, forbidden, personOf } from "pairz";
import { runsOrg } from "pairz/features/spaces/contract";
import type { Plan } from "../collections/billingPlan.ts";

export const staffOnly = (ctx: Context) => {
  if (ctx.actor?.staff !== true) throw forbidden("Only platform staff do this.");
};

export async function runsIt(ctx: Context) {
  if (ctx.actor?.staff === true) return;
  const me = await ctx.call<{ role?: string | null }>("org.me", {});
  if (!runsOrg(me.role)) throw forbidden("Only the org's owners and admins do this.");
}

export const by = (ctx: Context) => personOf(ctx.actor) ?? ctx.actor?.id;

export const plans = (ctx: Context) => ctx.as().db.collection<Plan>("billingPlan");
