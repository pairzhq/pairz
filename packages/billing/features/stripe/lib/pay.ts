/** What paying's Actions share: who may pay for the org, its plan as Stripe sees it, the org. */
import { type Context, forbidden, invalid } from "pairz";
import { runsOrg } from "pairz/features/access/contract";
import type { Plan } from "../../../credits/contract.ts";
import type { StripeSettings } from "./settings.ts";

/** Only the org's owners and admins pay for it (and platform staff). */
export async function runsIt(ctx: Context) {
  if (ctx.actor?.staff === true) return;
  const me = await ctx.call<{ role?: string | null }>("org.me", {});
  if (!runsOrg(me.role)) throw forbidden("Only the org's owners and admins do this.");
}

export const planOf = (ctx: Context) => ctx.as().call<Plan>("billing.plan", {});

/** A plan as going live leaves it: a test mode's customer and subscription mean nothing there. */
export function fresh(set: StripeSettings, plan: Plan): Plan {
  if (!set.live || !plan.sandbox) return plan;
  const { customer: _c, subscription: _s, seller: _l, status: _t, ...rest } = plan;
  return rest as Plan;
}

export const orgOf = (ctx: Context) => {
  const org = ctx.resources.org as { id?: string } | undefined;
  if (!org?.id) throw invalid("This app doesn't sell by org.");
  return org.id;
};
