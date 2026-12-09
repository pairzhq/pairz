/**
 * The stripe feature's contract: its settings (the `stripe` resource, which an
 * app patches: `StripeSettings`, each account that sells a `Seller`), the API
 * version it calls Stripe on, and how it calls it (`stripeCall`), for the
 * webhook (`stripeWebhook`) and other features that read what Stripe says. The
 * rest is reached by name: its Actions (`billing.checkout`, `billing.portal`,
 * `billing.sellable`, `stripe.seats`).
 */
export { API_VERSION, stripeCall } from "./lib/api.ts";
export { settingsOf } from "./lib/settings.ts";
export type { Seller, StripeSettings } from "./lib/settings.ts";
