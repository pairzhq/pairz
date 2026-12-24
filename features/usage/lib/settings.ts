/** Usage's settings: the `usage` resource, which an app patches. */
import type { Resources } from "../../../runtime/mod.ts";
import { CATEGORIES, type Categories } from "./categories.ts";
import { type Rollups, UNITS } from "./totals.ts";

export type UsageSettings = {
  /**
   * How whole days are rolled up, so totals over many days read each day's
   * groups rather than its records. Totals are the same either way. The
   * `usage.close` schedule (00:10 UTC) closes each day; `schedules:
   * { "usage.close": null }` turns rollups off. By `tags.agent`, `tags.purpose`, `tags.person`,
   * `tags.space` and `tags.plugin` unless said.
   */
  rollups?: Rollups;
  /** What each category holds, by name: its types (`CATEGORIES` unless said). */
  categories?: Categories;
  /**
   * Whoever keeps an org's plan: the Action naming its price list among
   * `resources.priceLists` (none: `resources.price`). Answers its name or null.
   */
  priceList?: string;
};

export const DEFAULTS: Required<Pick<UsageSettings, "rollups" | "categories">> = {
  rollups: {
    dimensions: ["tags.agent", "tags.purpose", "tags.person", "tags.space", "tags.plugin"],
    units: UNITS,
    recheck: 7,
  },
  categories: CATEGORIES,
};

const usageOf = (ctx: { resources: Resources }) =>
  ctx.resources.usage as Partial<UsageSettings> | undefined;

/** How usage is rolled up, as configured. */
export const rollupsOf = (ctx: { resources: Resources }): Rollups => ({
  ...DEFAULTS.rollups,
  ...usageOf(ctx)?.rollups,
});

/** The categories, as configured. */
export const categoriesOf = (ctx: { resources: Resources }): Categories =>
  usageOf(ctx)?.categories ?? DEFAULTS.categories;
