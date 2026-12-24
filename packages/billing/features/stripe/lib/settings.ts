/** Stripe's settings: the `stripe` resource, which an app patches. */
import type { Resources, Runtime } from "pairz";

/** A Stripe account that sells: an org pays one of them. */
export type Seller = {
  /** The account's key (a restricted one), and what signs its webhooks. */
  key: string;
  webhookSecret: string;
  /** What it charges in, lowercase, and USD per unit of it, when it isn't USD. */
  currency: string;
  rate?: number;
  /** The billing countries it sells to (ISO, `BR`); none: anyone a seller doesn't name. */
  countries?: string[];
  /** The product credits are sold as, and each plan's price for a seat. */
  credits: string;
  prices: Record<string, string>;
  /** The customer portal's configuration; none: the account's default. */
  portal?: string;
};

/** What partners are paid from, with Stripe's Global Payouts (`stripePayouts`). */
export type StripePayouts = {
  /** A key of its own (a secret), with the permissions to send payouts to recipients. */
  key: string;
  /** The financial account the money leaves, in dollars (`fa_…`). */
  account: string;
  /**
   * How recipients of a country are paid, by its code (`{ GB: { bank_accounts: { local: {
   * requested: true } } } }`, as Stripe names them), where that isn't what's asked for already.
   */
  capabilities?: Record<string, Record<string, unknown>>;
};

export type StripeSettings = {
  /**
   * The accounts that sell, by name: each with its key and webhook secret (secrets), currency,
   * countries and prices (see `Seller`).
   */
  sellers: Record<string, Seller>;
  /** The account that sells unless a country says otherwise. */
  seller: string;
  /** The app's address, for coming back from checkout. */
  url: string;
  /** Real money: a test mode's customers and subscriptions don't carry over. */
  live?: boolean;
  /** What partners are paid from; none: Stripe pays nobody. */
  payouts?: StripePayouts;
  /**
   * Where the webhook finds an org's runtime, in an app of many (the
   * directory's: its `runtimes`); without it, the webhook's own runtime.
   */
  orgs?: { get(org: string): Promise<Runtime | undefined> };
};

export const settingsOf = (ctx: { resources: Resources }): StripeSettings =>
  (ctx.resources.stripe ?? { sellers: {}, seller: "", url: "" }) as StripeSettings;

/** Who sells to an org: who it already pays; else who sells to its country; else the default. */
export function sellerFor(
  set: StripeSettings,
  had: string | undefined,
  country?: string,
): [string, Seller] | undefined {
  const named = (name: string): [string, Seller] | undefined =>
    set.sellers[name] ? [name, set.sellers[name]] : undefined;
  if (had) return named(had);
  const upper = country?.toUpperCase();
  const found = Object.entries(set.sellers).find(([, s]) => upper && s.countries?.includes(upper));
  return found ?? named(set.seller);
}
