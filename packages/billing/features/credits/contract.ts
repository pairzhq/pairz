/**
 * The credits feature's contract: what a way of paying may import, the shapes of
 * what it keeps (`Credit`, `Payment`, `Plan`) and of its settings (`CreditsSettings`, the
 * `billing` resource), what it tells `billing.apply`, and whether an org's kind fits a plan
 * (`unfit`, `orgKind`), and what orgs' payments gave the partners that brought them (`sharesBy`),
 * for the app to answer the directory; and which partner brought this one (`partnerOf`). The rest it reaches by name: `billing.plan` (the org's
 * plan, started if need be) and `billing.apply` (a payment, or a plan
 * changed), and its own Actions through `resources.billing.pay`. What model
 * tier the org's plan gives its agents, others ask through the `planTier`
 * resource it fills (`billing.tier`).
 */
import type { Plan } from "./collections/billingPlan.ts";

export type { PaymentFact, PeriodFact, PlanFact } from "./lib/apply.ts";
export type { Credit } from "./collections/credit.ts";
export type { Payment, Share } from "./collections/payment.ts";
export { type OrgShares, partnerOf, sharesBy } from "./lib/shares.ts";
export type { Plan } from "./collections/billingPlan.ts";
export type { CreditsSettings, PlanTerms } from "./lib/settings.ts";
export { orgKind, unfit } from "./lib/settings.ts";

/**
 * How many seats are charged for: its people, or its fixed number, less those
 * waived while that lasts. A waiver naming nobody waives every seat.
 */
export function billableSeats(
  plan: Pick<Plan, "seats" | "waived">,
  people: number,
  now: string,
): number {
  const total = plan.seats ?? people;
  const waived = plan.waived?.seats;
  if (!waived || (waived.until && waived.until <= now)) return total;
  return waived.people?.length ? Math.max(total - waived.people.length, 0) : 0;
}
