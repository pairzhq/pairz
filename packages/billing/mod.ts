/**
 * Billing (`@pairz/billing`): what an org has to spend, and paying for it,
 * built on what events say was used (`usage`, in
 * `pairz/features/usage`), whose prices it counts.
 *
 * - `credits`: an org's plan, credits and payments, its balance and budget,
 *   and the check that stops it at its limit (the `spending` resource
 *   whatever spends reads); staff change plans and give credits by hand.
 * - `stripe`: one way an org pays, by Stripe's Checkout and portal; what was
 *   paid lands by a signed webhook (`stripeWebhook`, in the runtime of the
 *   app's one address: the directory's, with many orgs).
 * - `stripePayouts`: what the directory pays partners with, by Stripe's
 *   Global Payouts, once staff approve it (in the directory's runtime).
 *
 * ```ts
 * import { usage } from "pairz/features/usage";
 * import { credits, stripe, stripeWebhook } from "@pairz/billing";
 *
 * features: [models, chat, usage, credits, stripe, stripeWebhook, …]
 * ```
 *
 * Their front end is `@pairz/billing/web` (`creditsWeb`: the org page's
 * Billing, the note above where you type); their shapes,
 * `@pairz/billing/contract`.
 */
export { credits } from "./features/credits/mod.ts";
export type { Credit, CreditsSettings, Payment, Plan, PlanTerms } from "./features/credits/mod.ts";
export { API_VERSION, stripe } from "./features/stripe/mod.ts";
export type { Seller, StripeSettings } from "./features/stripe/mod.ts";
export { EVENTS, stripeWebhook } from "./features/stripe-webhook/mod.ts";
export { stripePayouts } from "./features/stripe-payouts/mod.ts";
export type { StripePayouts } from "./features/stripe-payouts/mod.ts";
