/**
 * What plugins charged an org over a time, each by name: how many of what
 * (`{ of: "card", count: 4 }`, as each price's entry says what it was for)
 * and what that came to; and apart, what their agents' work did at the prices
 * they set. A refund takes from the sum, and stays counted.
 */
import type { Context } from "pairz";
import { CATEGORIES, type PriceTotals } from "pairz/features/usage/contract";

export type PluginCharges = {
  plugin: string;
  title: string;
  price: number;
  /** What it charged for by itself, by kind of thing. */
  counts: { of?: string; count: number }[];
  /** What of `price` is its agents' work, and the like. */
  work: number;
};

/** What's metered however it's priced, and so not a plugin's own charge. */
const METERED = ["agents", "computers", "apps"].filter((category) => category in CATEGORIES);

export async function chargedByPlugins(ctx: Context, since: string): Promise<PluginCharges[]> {
  const by = ["tags.plugin", "category", "tags.purpose"];
  const { totals, names } = await ctx.call<{
    totals: PriceTotals[];
    names: Record<string, Record<string, { name: string }>>;
  }>("usage.org", {
    filter: { "tags.plugin": { $exists: true }, at: { $gte: since } },
    by,
    units: [],
  });
  const plugins = new Map<string, PluginCharges>();
  for (const { key, price, uses, unpriced } of totals) {
    const plugin = String(key["tags.plugin"]);
    const its = plugins.get(plugin) ?? {
      plugin,
      title: names["tags.plugin"]?.[plugin]?.name ??
        plugin[0].toUpperCase() + plugin.slice(1).replaceAll("-", " "),
      price: 0,
      counts: [],
      work: 0,
    };
    plugins.set(plugin, its);
    its.price += price;
    if (METERED.includes(String(key.category))) its.work += price;
    else if (uses > unpriced) {
      const of = typeof key["tags.purpose"] === "string" ? key["tags.purpose"] : undefined;
      const had = its.counts.find((one) => one.of === of);
      if (had) had.count += uses - unpriced;
      else its.counts.push({ ...(of ? { of } : {}), count: uses - unpriced });
    }
  }
  return [...plugins.values()].filter(({ price, counts }) => price || counts.length)
    .sort((a, b) => b.price - a.price || a.title.localeCompare(b.title));
}
