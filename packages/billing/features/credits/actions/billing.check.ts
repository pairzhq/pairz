/**
 * `billing.check` `{ type?, subject?, tags? }`: whether the org can spend now,
 * before a model call, a search, a wake, a build (the `spending` resource
 * names it). It answers `{ ok }`, or `{ ok: false, why, message }`. With no
 * credits or no budget left, nothing that costs money starts, whatever its
 * price: a price of 0 costs the app all the same, and the price isn't known
 * yet.
 *
 * It reads what's left in memory, which costs no database read. Memory can
 * only say yes: when it says spent, or is stale, what's due is written and
 * it's worked out again from what's kept before anyone's stopped.
 *
 * What nobody is charged for has a limit of its own (`uncharged`). Once it's
 * reached, a use that says what it is (`type`) stops when it wouldn't be
 * charged for (`usage.charged`), and any other goes on.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { leftOf, OK, refresh, unchargedVerdict, verdictOf } from "../lib/standing.ts";

export default defineAction({
  description: "Whether the org can spend now, and why not",
  record: false,
  run: async (ctx, use: { type?: string; subject?: string; tags?: Record<string, string> }) => {
    if (!settingsOf(ctx).enforce) return OK;
    const now = new Date().toISOString();
    const kept = await leftOf(ctx);
    let left = kept && now < kept.until ? kept : undefined;
    const again = async () => {
      try {
        return await refresh(ctx, now);
      } catch (error) {
        // Called from a read, which can't write: what's there answers, and nothing there says yes.
        if ((error as Error).message === "Queries are read-only") return kept;
        throw error;
      }
    };
    if (!left || !verdictOf(left).ok) left = await again();
    if (!left) return OK;
    const verdict = verdictOf(left);
    if (!verdict.ok || left.uncharged > 0 || !use.type) return verdict;
    const { charged } = await ctx.call<{ charged: boolean }>("usage.charged", {
      type: use.type,
      subject: use.subject ?? "",
      ...(use.tags ? { tags: use.tags } : {}),
    });
    return charged ? OK : unchargedVerdict(await again() ?? left, now);
  },
});
