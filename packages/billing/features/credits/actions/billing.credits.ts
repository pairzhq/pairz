/**
 * `billing.credits` `{}`: what credits the org's plan gives (the `planCredits`
 * resource), for pages that say how far they go: its name and title, the
 * amount (USD), once (a trial's) or each month, and whether that's per seat.
 * A plan that gives none (Free, for a team) says 0, once. Null while limits
 * are off.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { planOf, termsFor } from "../lib/standing.ts";

export default defineAction({
  description: "What credits the org's plan gives",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const set = settingsOf(ctx);
    if (!set.enforce) return null;
    const plan = await planOf(ctx);
    const name = plan?.name ?? set.start;
    const terms = plan?.terms ?? termsFor(ctx, name);
    if (!terms) return null;
    const credits = terms.credits ?? {};
    const said = { plan: name, title: terms.title };
    if (credits.perSeat) {
      return { ...said, amount: credits.perSeat, every: "month", perSeat: true };
    }
    if (credits.monthly) return { ...said, amount: credits.monthly, every: "month" };
    return { ...said, amount: credits.once ?? 0, every: "once" };
  },
});
