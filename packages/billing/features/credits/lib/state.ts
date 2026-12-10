/**
 * What people see of where the org stands: who's looking (`sight`), what of a
 * waiver who runs the org sees, and the plans it can move to by itself.
 */
import type { Context } from "pairz";
import { runsOrg } from "pairz/features/spaces/contract";
import type { Plan } from "../collections/billingPlan.ts";
import {
  type CreditsDefaults,
  type CreditsSettings,
  orgKind,
  type PlanTerms,
  unfit,
} from "./settings.ts";

/** A waiver as who runs the org sees it: what, and until when; why and who are staff's. */
export const withoutWhy = (waived: NonNullable<Plan["waived"]>) =>
  Object.fromEntries(
    Object.entries(waived).map(([what, w]) => {
      const { reason: _reason, by: _by, ...shown } = w as { reason?: string; by?: string };
      return [what, shown];
    }),
  );

/** A plan as it's offered: what it is, costs and gives, and who it's for. */
export const offer = ([name, terms]: [string, PlanTerms]) => ({
  name,
  title: terms.title,
  seat: terms.seat,
  credits: terms.credits,
  ...(terms.for ? { for: terms.for } : {}),
});

/**
 * The plans an org can move to by itself: those a seat's price is known for,
 * that its way of paying can sell it now, for its kind of org (its own kind's
 * first); and apart, those only another kind of org can have.
 */
export async function offersOf(ctx: Context, set: CreditsSettings & CreditsDefaults) {
  const kind = orgKind(ctx);
  const sold = set.pay?.sellable
    ? new Set(await ctx.call<string[]>(set.pay.sellable, {}))
    : undefined;
  const priced = Object.entries(set.plans)
    .filter(([name, terms]) => terms.seat && (!sold || sold.has(name)));
  const fits = priced.filter(([, terms]) => !unfit(terms, kind))
    .sort(([, a], [, b]) => Number(b.for === kind) - Number(a.for === kind));
  const elsewhere = priced.filter(([, terms]) => unfit(terms, kind));
  return {
    plans: fits.map(offer),
    ...(elsewhere.length ? { elsewhere: elsewhere.map(offer) } : {}),
  };
}

export async function sight(ctx: Context) {
  const me = await ctx.call<{ role?: string | null; staff?: boolean }>("org.me", {})
    .catch(() => undefined);
  const staff = me?.staff === true || ctx.actor?.staff === true;
  return { staff, runs: staff || runsOrg(me?.role) };
}
