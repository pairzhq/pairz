/**
 * Totals of records, grouped by fields: `type`, `subject`, `day`, `month`,
 * `category` (see categories.ts), `tags.<name>`, or any other. The store
 * sums them (`aggregate`): only the groups come back, however many records
 * there are.
 *
 * With rollups (see actions/usage.close.ts), the whole closed days a query covers
 * come from them: each day's few groups instead of its records. The rest
 * (open days, and the part of a day a time filter cuts) comes from the
 * records. The totals are the same either way; rollups make them cheaper.
 */
import type {
  Accumulator,
  Expr,
  Filter,
  ReadCollection,
  ReadContext,
  Stage,
} from "../../../runtime/mod.ts";
import type { UsageRecord } from "../collections/usage.ts";
import type { ClosedDay } from "../collections/usageClosed.ts";
import { byTypes, CATEGORIES, type Categories, categoryOf } from "./categories.ts";
import { addDays, firstWholeDay, lastWholeDay } from "./days.ts";
import { type Quantities, round } from "./rate.ts";

/** What uses are measured in, unless a query names its own. */
export const UNITS = ["input", "output", "cached", "cacheWrite", "reasoning", "seconds", "calls"];

export type Totals = {
  /** The values grouped by. */
  key: Record<string, unknown>;
  quantities: Quantities;
  /** USD, in all and by part (the units summed). */
  cost: number;
  price: number;
  costs: Quantities;
  prices: Quantities;
  /** What caching saved (USD), less what writing the cache cost more. */
  saved: { cost: number; price: number };
  /** Uses counted: corrections aren't uses, nor calls that failed saying nothing of theirs. */
  uses: number;
  /** Uses with no cost or price. */
  unpriced: number;
};

/** Totals as people see them: what they're charged (the price), not what it cost. */
export type PriceTotals = Omit<Totals, "cost" | "costs" | "saved"> & { saved: { price: number } };

export const priceOnly = ({ cost: _cost, costs: _costs, saved, ...rest }: Totals): PriceTotals => ({
  ...rest,
  saved: { price: saved.price },
});

/** How usage is rolled up by day. */
export type Rollups = {
  /** Record fields grouped by besides type and subject: `tags.<name>` or `catalog`. */
  dimensions: string[];
  /** Quantities summed. */
  units: string[];
  /** Closed days counted again at each close, for records that came late. */
  recheck: number;
};

/**
 * What a closed day was rolled up by (its dimensions and units), and that it
 * says what nobody was charged for, kept with it: rollups of another shape
 * don't hold what's asked now, so they're read only once every closed day has
 * been closed again in this one.
 */
export const shapeOf = (rollups: Rollups): string =>
  JSON.stringify([rollups.dimensions, rollups.units, "uncharged"]);

type Group = Record<string, unknown> & { _id: Record<string, unknown> };

/** A field to group records by: `day` and `month` cut the time. */
const ofRecords = (field: string): Expr =>
  field === "day"
    ? { $substr: ["$at", 0, 10] }
    : field === "month"
    ? { $substr: ["$at", 0, 7] }
    : `$${field}`;

/** The same field in rollups, which name their day. */
const ofRollups = (field: string): Expr =>
  field === "day" ? "$day" : field === "month" ? { $substr: ["$day", 0, 7] } : `$${field}`;

/**
 * Sums what `filter` matches, grouped by `key`, and also by whether it's a
 * correction (`""` for one, whatever it corrects; null for a use), whether
 * it failed and what it left unpriced (few kinds of each), so `fold` can
 * count uses. Entries and rollups are summed alike; `count` is how a group
 * counts what it holds.
 */
export const summing = (
  filter: Filter,
  key: Record<string, Expr>,
  units: string[],
  count: Accumulator,
): Stage[] => [
  { $match: filter },
  {
    $group: {
      _id: {
        ...key,
        _corrects: { $substr: ["$corrects", 0, 0] },
        _failed: "$failed",
        _unpriced: "$unpriced",
      },
      ...Object.fromEntries(units.flatMap((unit) => [
        [unit, { $sum: `$quantities.${unit}` }],
        [`cost_${unit}`, { $sum: `$costs.${unit}` }],
        [`price_${unit}`, { $sum: `$prices.${unit}` }],
      ])),
      cost: { $sum: "$cost" },
      price: { $sum: "$price" },
      savedCost: { $sum: "$saved.cost" },
      savedPrice: { $sum: "$saved.price" },
      n: count,
    },
  },
];

/**
 * Groups (from records, rollups or both) folded into totals by their key.
 * Asked by `category`, they were grouped by type: each says its category
 * instead (and its type only when asked), and those of one category fold
 * together.
 */
function fold(groups: Group[], units: string[], by: string[], categories: Categories): Totals[] {
  const out = new Map<string, Totals>();
  const sorted = by.includes("category");
  for (const group of groups) {
    const { _corrects, _failed, _unpriced, ...grouped } = group._id;
    const key = sorted
      ? Object.fromEntries(by.map((field) => [
        field,
        field === "category" ? categoryOf(grouped.type, categories) : grouped[field],
      ]))
      : grouped;
    const id = JSON.stringify(key);
    const sum = out.get(id) ?? {
      key,
      quantities: {},
      cost: 0,
      price: 0,
      costs: {},
      prices: {},
      saved: { cost: 0, price: 0 },
      uses: 0,
      unpriced: 0,
    } as Totals;
    const add = (into: Quantities, unit: string, value: unknown) => {
      const n = Number(value ?? 0);
      if (n) into[unit] = round((into[unit] ?? 0) + n);
    };
    for (const unit of units) {
      add(sum.quantities, unit, group[unit]);
      add(sum.costs, unit, group[`cost_${unit}`]);
      add(sum.prices, unit, group[`price_${unit}`]);
    }
    sum.cost = round(sum.cost + Number(group.cost ?? 0));
    sum.price = round(sum.price + Number(group.price ?? 0));
    sum.saved.cost = round(sum.saved.cost + Number(group.savedCost ?? 0));
    sum.saved.price = round(sum.saved.price + Number(group.savedPrice ?? 0));
    if (typeof _corrects !== "string" && !_failed) {
      sum.uses += Number(group.n);
      if (Array.isArray(_unpriced) && _unpriced.length) sum.unpriced += Number(group.n);
    }
    out.set(id, sum);
  }
  return [...out.values()];
}

type Bounds = { $gte?: string; $gt?: string; $lt?: string; $lte?: string };

/** A time filter rollups can serve: only bounds, each a string. */
const bounds = (at: unknown): Bounds | undefined =>
  at === undefined ? {} : at && typeof at === "object" && !Array.isArray(at) &&
      Object.entries(at).every(([op, v]) =>
        ["$gte", "$gt", "$lt", "$lte"].includes(op) && typeof v === "string"
      )
    ? at as Bounds
    : undefined;

/**
 * The closed days a query can take from rollups: whole days within its time
 * bounds, when everything it filters and groups by is in them.
 */
async function rolled(
  db: ReadContext["db"],
  rollups: Rollups,
  filter: Filter,
  by: string[],
  units: string[],
): Promise<{ from: string; through: string } | undefined> {
  const fields = new Set(["type", "subject", ...rollups.dimensions]);
  if (!by.every((field) => field === "day" || field === "month" || fields.has(field))) return;
  if (!units.every((unit) => rollups.units.includes(unit))) return;
  if (!Object.keys(filter).every((key) => key === "at" || fields.has(key))) return;
  const at = bounds(filter.at);
  if (!at) return;
  const closed = db.collection<ClosedDay>("usageClosed");
  const [first, last] = await Promise.all([
    closed.findOne({}, { sort: { _id: 1 } }),
    closed.findOne({}, { sort: { _id: -1 } }),
  ]);
  if (!first || !last) return;
  // Closing again goes from the first day on: once both ends are of this shape, every day is.
  const shape = shapeOf(rollups);
  if (first.shape !== shape || last.shape !== shape) return;
  let from = first._id;
  let through = last._id;
  // After a time: from what sorts right after it.
  for (const bound of [at.$gte, at.$gt && `${at.$gt}\0`]) {
    if (bound === undefined) continue;
    const day = firstWholeDay(bound);
    if (!day) return;
    if (day > from) from = day;
  }
  for (const bound of [at.$lt, at.$lte]) {
    if (bound === undefined) continue;
    const day = lastWholeDay(bound);
    if (!day) return;
    if (day < through) through = day;
  }
  return from <= through ? { from, through } : undefined;
}

/**
 * Totals of what `filter` matches, grouped `by` fields, summing `units`.
 * With `db` and `rollups`, whole closed days come from rollups; `categories`
 * says what each category holds (the defaults, unless given).
 */
export async function totals(
  records: ReadCollection<UsageRecord>,
  params: { filter?: Filter; by?: string[]; units?: string[] } = {},
  options: { db?: ReadContext["db"]; rollups?: Rollups; categories?: Categories } = {},
): Promise<Totals[]> {
  const categories = options.categories ?? CATEGORIES;
  const filter = byTypes(params.filter ?? {}, categories);
  const asked = params.by ?? [];
  // A category is its types: grouped by type, then folded (see `fold`).
  const by = asked.includes("category")
    ? [...new Set(asked.map((field) => field === "category" ? "type" : field))]
    : asked;
  const units = params.units ?? UNITS;
  const done = (groups: Group[]) => fold(groups, units, asked, categories);
  const raw = (f: Filter) =>
    records.aggregate<Group>(
      summing(f, Object.fromEntries(by.map((x) => [x, ofRecords(x)])), units, { $count: {} }),
    );
  const span = options.db && options.rollups &&
    await rolled(options.db, options.rollups, filter, by, units);
  if (!span) return done(await raw(filter));
  // Records before the closed days and after them, and the closed days' rollups between.
  const { at, ...rest } = filter as Filter & { at?: Bounds };
  const lower = { ...(at?.$gte ? { $gte: at.$gte } : {}), ...(at?.$gt ? { $gt: at.$gt } : {}) };
  const upper = { ...(at?.$lt ? { $lt: at.$lt } : {}), ...(at?.$lte ? { $lte: at.$lte } : {}) };
  // An edge the bounds leave nothing in isn't read: bounds on whole days leave neither.
  const next = addDays(span.through, 1);
  const before = !(at?.$gte !== undefined && at.$gte >= span.from) &&
    !(at?.$gt !== undefined && at.$gt >= span.from);
  const after = !(at?.$lt !== undefined && at.$lt <= next) &&
    !(at?.$lte !== undefined && at.$lte < next);
  const parts = await Promise.all([
    before ? raw({ ...rest, at: { ...lower, $lt: span.from } }) : [],
    options.db!.collection("usageRollup").aggregate<Group>(
      summing(
        { ...rest, day: { $gte: span.from, $lte: span.through } },
        Object.fromEntries(by.map((x) => [x, ofRollups(x)])),
        units,
        { $sum: "$n" },
      ),
    ),
    after ? raw({ ...rest, at: { ...upper, $gte: next } }) : [],
  ]);
  return done(parts.flat());
}
