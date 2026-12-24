/**
 * Usage across an org, where the app serves many orgs. `usage.totals` gives a
 * person their own usage; these give an org's owners, admins and finance
 * (and platform staff) everyone's, after asking the org who's calling
 * (spaces' `org.me`). Anyone else gets their own, as `usage.totals` gives
 * it. Each says whose it is (`all`).
 *
 * - `usage.org`: totals as `usage.totals` sums them (`{ filter, by, units }`):
 *   by day or month, category (agents, computers, apps), space
 *   (`tags.space`), person (`tags.person`), agent (`tags.agent`), model
 *   (`subject`); with the names of what it groups by, where the caller
 *   reaches them (`names`: a space's, say).
 * - `usage.activity` (usage.activity.ts): the latest things done, newest first.
 *
 * People see prices: what they're charged. What it cost (and so the margin)
 * only platform staff see; each says whether it shows them (`costs`). Both
 * only read, so neither is recorded.
 */
import { defineAction, type Filter, people } from "../../../runtime/mod.ts";
import type { UsageRecord } from "../collections/usage.ts";
import { named } from "../lib/names.ts";
import { categoriesOf, rollupsOf } from "../lib/settings.ts";
import { priceOnly, totals, UNITS } from "../lib/totals.ts";
import { pricesOnly, sight } from "../lib/sight.ts";

export default defineAction({
  description:
    "Usage totals across the whole org, for its owners, admins and finance; your own for others",
  record: false,
  allow: people,
  run: async (ctx, input: {
    filter?: Record<string, unknown>;
    by?: string[];
    units?: string[];
  }) => {
    const { all, costs, mine } = await sight(ctx);
    if (!costs) pricesOnly(input as { filter?: Filter; by?: string[] });
    // Uses are read as the system: everyone's once the org says they run it, else theirs.
    const system = ctx.as();
    const by = input.by ?? [];
    const found = await totals(
      system.db.collection<UsageRecord>("usage"),
      { filter: { ...(input.filter ?? {}) as Filter, ...mine }, by, units: input.units ?? UNITS },
      { db: system.db, rollups: rollupsOf(ctx), categories: categoriesOf(ctx) },
    );
    // What it's grouped by, named as the caller reads it.
    const names = await named(
      ctx,
      Object.fromEntries(by.map((field) => [field, found.map((t) => t.key[field])])),
    );
    return { totals: costs ? found : found.map(priceOnly), all, costs, names };
  },
});
