/**
 * Stripe's payouts have nothing for other features: the directory reaches their adapter by its
 * name (`directory.payouts.adapter: "stripe"`). Their settings are stripe's (`stripe.payouts`:
 * `StripePayouts`), which the app patches.
 */
export type { StripePayouts } from "../stripe/contract.ts";
