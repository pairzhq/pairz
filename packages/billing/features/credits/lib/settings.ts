/** Credits' settings: the `billing` resource, which an app patches. */
import type { Resources } from "pairz";

/** A plan: the terms an org on it gets. */
export type PlanTerms = {
  title: string;
  seat?: { price: number; currency: string };
  credits?: { once?: number; monthly?: number; perSeat?: number };
  prices?: string;
  /**
   * The month's limit it starts with (USD), flat and per seat; none: the app's `budget`. A plan
   * whose credits come each month needs one no lower than they are, or it stops before they're
   * used.
   */
  budget?: { monthly?: number; perSeat?: number };
  /** Which orgs may be on it: a person's own, or a team's; none: any. */
  for?: "personal" | "team";
  /** The model tier its orgs' agents use while the org hasn't chosen one (`billing.tier`). */
  models?: string;
};

/** What kind of org this is (`personal` or `team`), where the app serves many. */
export const orgKind = (ctx: { resources: Resources }): string | undefined =>
  (ctx.resources.org as { kind?: string } | undefined)?.kind;

/**
 * Why an org of this kind can't be on a plan, in words, or nothing when it
 * can: a plan for personal orgs isn't a team's, and the other way round. An
 * org whose kind isn't known (an app that serves one) can be on any.
 */
export function unfit(terms: Pick<PlanTerms, "title" | "for">, kind?: string): string | undefined {
  if (!terms.for || !kind || terms.for === kind) return undefined;
  return terms.for === "team"
    ? `${terms.title} is for team orgs, and this is a personal one. Make a team org to move to it.`
    : `${terms.title} is for personal orgs, and this one is a team's.`;
}

export type CreditsSettings = {
  /**
   * Whether limits apply (yes unless said). Off, nothing starts: no plans, no
   * trials, no balances, and nobody's stopped, though staff can prepare orgs.
   */
  enforce?: boolean;
  /** The plans there are (unless said, one: `free`, "Free", 5 credits once). */
  plans?: Record<string, PlanTerms>;
  /** The plan an org starts on (`"free"` unless said). */
  start?: string;
  /** The month's limit an org starts with (USD); none: no limit. */
  budget?: number;
  /**
   * The share of a budget or of its credits used when it's said to be running low (0.8
   * unless said).
   */
  warnAt?: number;
  /**
   * The most an org may use in a month that costs something and isn't charged for, as a price of 0
   * makes it (USD, at cost); none: no limit. When it's reached, only what wouldn't be charged for
   * stops.
   */
  uncharged?: { limit: number; per: "month" };
  /** Amounts offered for buying credits, in USD (`[10, 25, 50, 100]` unless said). */
  topUps?: number[];
  /** The least one can buy, in USD (5 unless said). */
  topUpMin?: number;
  /** The most one can buy, in USD (2,000 unless said). */
  topUpMax?: number;
  /**
   * How an org pays, when something lets it (the Actions `stripe` names):
   * checking out, managing what it pays, and which plans can be sold to it
   * now (`sellable`: `{}` → plan names; none: every plan with a seat price).
   */
  pay?: { checkout: string; portal: string; sellable?: string };
  /** Real money: what came from a test mode stops counting. */
  live?: boolean;
};

/** What's set unless the app says. */
export type CreditsDefaults = Required<
  Omit<CreditsSettings, "budget" | "uncharged" | "pay" | "live">
>;

export const DEFAULTS: CreditsDefaults = {
  enforce: true,
  plans: { free: { title: "Free", credits: { once: 5 } } },
  start: "free",
  warnAt: 0.8,
  topUps: [10, 25, 50, 100],
  topUpMin: 5,
  topUpMax: 2000,
};

export const settingsOf = (ctx: { resources: Resources }): CreditsSettings & CreditsDefaults => ({
  ...DEFAULTS,
  ...(ctx.resources.billing as Partial<CreditsSettings> | undefined),
});
