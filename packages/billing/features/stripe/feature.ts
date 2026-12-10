/**
 * Stripe: one way an org pays for `credits`, through Stripe's Checkout and customer portal.
 * Checkout and the customer portal are Stripe's pages, so no card reaches the
 * app; what was paid lands by a signed webhook (`stripeWebhook`, its route
 * `POST /__stripe/<seller>`), as `billing.apply`.
 * One or more accounts sell (`sellers`): an org stays with whichever first took
 * its money, chosen by its billing country. A plan is offered to an org only
 * once its seller has a price for it (`billing.sellable`).
 *
 *   features: [usage, credits, stripe, stripeWebhook, …]
 *   resources: { stripe: { url, seller: "main", sellers: { main: { key, … } } } }
 *
 * With many orgs, the webhook is the directory's (one address per account),
 * and finds each org's runtime in the app's orgs:
 *
 *   directory's features: [identity, directory, stripeWebhook, …]
 *   resources: { stripe: { ...stripeSettings, orgs } }
 */
import type { Feature } from "pairz";

export default { requires: ["credits"] } satisfies Partial<Feature>;
