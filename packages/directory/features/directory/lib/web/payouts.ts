/**
 * What partners are paid, as words: a month, how a payout stands, and what a
 * month comes to. Pure.
 */
import { formatDate } from "pairz/web/words";
import type { ConsolePayouts, PayoutState } from "./orgs.ts";
import { say } from "./words.ts";

/** A month (`YYYY-MM`), as people say it. */
export const monthSaid = (month: string): string =>
  formatDate(new Date(`${month}-15T00:00:00Z`), {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

/** How a payout stands, as a label with the toolkit's tone for it. */
export const payoutSaid = (
  state: PayoutState,
): { label: string; tone: "success" | "neutral" | "primary" | "warning" | "destructive" } =>
  ({
    approved: { label: say("payoutApproved"), tone: "primary" as const },
    sending: { label: say("payoutSending"), tone: "primary" as const },
    paid: { label: say("payoutPaid"), tone: "success" as const },
    failed: { label: say("payoutFailed"), tone: "destructive" as const },
    returned: { label: say("payoutReturned"), tone: "warning" as const },
  })[state];

/** What staff approve now: each partner owed enough, with somewhere to be paid; and its total. */
export function approvable(list: Pick<ConsolePayouts, "partners">) {
  const payouts = list.partners.filter((p) => p.pays > 0 && p.can)
    .map(({ partner, pays }) => ({ partner, amount: pays }));
  return {
    payouts,
    total: Math.round(payouts.reduce((sum, p) => sum + p.amount * 100, 0)) / 100,
  };
}
