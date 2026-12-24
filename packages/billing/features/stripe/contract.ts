/**
 * The stripe feature's contract: its settings (the `stripe` resource, which an
 * app patches: `StripeSettings`, each account that sells a `Seller`), the API
 * version it calls Stripe on, and how it calls it (`stripeCall`, and
 * `stripeJson` for its addresses under `/v2`), and an amount it says, in the
 * currency's main unit (`mainOf`), for the
 * webhook (`stripeWebhook`) and other features that read what Stripe says. The
 * rest is reached by name: its Actions (`billing.checkout`, `billing.portal`,
 * `billing.sellable`, `stripe.seats`).
 */
export { API_VERSION, stripeCall, stripeJson } from "./lib/api.ts";
export { mainOf } from "./lib/money.ts";
export { settingsOf } from "./lib/settings.ts";
export type { Seller, StripePayouts, StripeSettings } from "./lib/settings.ts";
