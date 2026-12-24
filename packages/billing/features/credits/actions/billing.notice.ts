/**
 * `billing.notice` `{}`: what to say above the composer, if anything: that
 * the org can't spend (to everyone), or is running low (to those who can act
 * on it). It only reads and settles what's due, so it isn't recorded.
 */
import { defineAction, people } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { sight } from "../lib/state.ts";
import { leftOf, NO_LIMIT, refresh, verdictOf } from "../lib/standing.ts";

export default defineAction({
  description: "What to say above the composer about what the org can spend, if anything",
  record: false,
  allow: people,
  run: async (ctx, _input: Record<string, never>) => {
    if (!settingsOf(ctx).enforce) return null;
    const now = new Date().toISOString();
    const kept = await leftOf(ctx);
    const left = kept && now < kept.until ? kept : await refresh(ctx, now);
    const { runs } = await sight(ctx);
    const verdict = verdictOf(left);
    if (!verdict.ok) return { tone: "stop", why: verdict.why, text: verdict.message, runs };
    if (!runs) return null;
    if (left.lowCredits !== undefined && left.credits < left.lowCredits) {
      return { tone: "low", why: "credits", left: Math.max(left.credits, 0), runs };
    }
    if (
      left.lowBudget !== undefined && left.budget < left.lowBudget && left.budget < NO_LIMIT
    ) {
      return { tone: "low", why: "budget", left: Math.max(left.budget, 0), runs };
    }
    return null;
  },
});
