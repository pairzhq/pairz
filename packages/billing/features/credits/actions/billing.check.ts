/**
 * `billing.check` `{ purpose? }`: whether the org can spend now, before a
 * model call, a wake, a build (the `spending` resource names it). It answers
 * `{ ok }`, or `{ ok: false, why, message }`. It reads what's left in memory, which costs no
 * database read. Memory can only say yes: when it says spent, or is stale,
 * what's due is written and it's worked out again from what's kept before
 * anyone's stopped.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { leftOf, OK, refresh, verdictOf } from "../lib/standing.ts";

export default defineAction({
  description: "Whether the org can spend now, and why not",
  record: false,
  run: async (ctx, input: { purpose?: string }) => {
    const set = settingsOf(ctx);
    if (!set.enforce || (input.purpose && set.free.includes(input.purpose))) return OK;
    const now = new Date().toISOString();
    const left = await leftOf(ctx);
    if (left && now < left.until && verdictOf(left).ok) return OK;
    try {
      return verdictOf(await refresh(ctx, now));
    } catch (error) {
      // Called from a read, which can't write: what's there answers, and nothing there says yes.
      if ((error as Error).message === "Queries are read-only") return left ? verdictOf(left) : OK;
      throw error;
    }
  },
});
