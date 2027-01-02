/**
 * Price rules: what an event is charged for, as data. A feature declares the
 * collection that holds them (`CollectionDef.prices`), and the owner applies
 * them to each event just before it joins the log, in the commit that makes
 * it: so a price is on the event of the work it's for, goes when the commit
 * does, and never changes afterwards. Nothing reacts to a rule and nothing
 * else runs: it's a filter, then a cost and a price.
 *
 * - **Which events:** those of its types (`on`; any that says what it used,
 *   for a rule with `use` that names none), whose data matches `where`. It
 *   reads the data as it was given, large values too, less the collection's
 *   private fields, which no event holds.
 * - **What it prices:** the entries of the event's `usage` that match `use`,
 *   one by one; or, without `use`, an entry of its own, of type `plugin`.
 * - **How much:** `cost` and `price`, each a formula (formula.ts), the price
 *   at most `max`. One left out is as it was. A price that can't be worked
 *   out is none, and the entry says so (`unpriced`): the event is saved all
 *   the same.
 * - **Once** for each value of a field (`once`): its first charge claims
 *   `<rule>:<value>` in `sys.once`, in the same commit. A refund leaves it
 *   claimed. An entry nothing could price claims nothing.
 * - **Two that match:** one wins, once for the event and once for each entry:
 *   the first installed, then the first in its plugin's order. Those of
 *   another install that matched too are named on the entry (`clashes`).
 *
 * Never priced: what the owner moved onto the log (`usage.moved`),
 * corrections, and uses that failed saying nothing of how much.
 */
import { holdsRef, isBlobRef } from "./blobs.ts";
import { fieldsIn, type Formula, worth } from "./formula.ts";
import { check, get, matches } from "./mongo.ts";
import { filterPaths } from "./ops.ts";
import type { Emitted, Filter, UsageEntry } from "./store.ts";
import { CORRECTED, MOVED, tagsOf } from "./use.ts";

/** What `once` has claimed: `{ _id: "<rule>:<value>", at }`. No amounts. */
export const ONCE = "sys.once";

/** A price rule, as its collection holds it. */
export type PriceRule = {
  _id: string;
  /** The plugin it came with, the install that brought it, and where (none: everywhere). */
  plugin: string;
  install: string;
  space?: string;
  /** For one of several spaces, a field of the event's data that says whose what it adds is: `doc.own`. */
  spaceIn?: string;
  /** Its place in the plugin's list, and when the install was made: who goes first. */
  order: number;
  installedAt: string;
  /** The events it's for, by type. Any that says what it used, for one with `use` alone. */
  on?: string | string[];
  /** Which of them, by their data. */
  where?: Filter;
  /** Which of the event's entries it prices. None: it adds one of its own. */
  use?: Filter;
  /** A field of the event's data: charged one time for each of its values. */
  once?: string;
  /** The type of the entry it adds: `plugin`, unless said. */
  type?: string;
  cost?: Formula;
  price?: Formula;
  /**
   * The most one price may be.
   * @minimum 0
   */
  max?: number;
};

/** The rules as the owner keeps them: by event type, those that go first, first. */
export type PriceRules = {
  /** Those an event may match: by its type, and whether it says what it used. */
  of(event: Pick<Emitted, "type" | "usage">): PriceRule[];
  /** Whether a change to a collection's documents makes an event some rule is for. */
  hears(collection: string): boolean;
};

const NONE: PriceRule[] = [];
const UNPRICED = new Set([MOVED, CORRECTED]);
const CHANGE = /\.(created|updated|deleted)$/;

const typesOf = (rule: PriceRule) => rule.on === undefined ? [] : [rule.on].flat();

const first = (a: PriceRule, b: PriceRule) =>
  a.installedAt < b.installedAt
    ? -1
    : a.installedAt > b.installedAt
    ? 1
    : a.install < b.install
    ? -1
    : a.install > b.install
    ? 1
    : a.order - b.order;

/** What stops a rule from being one, if anything. */
function wrong(rule: PriceRule): string | undefined {
  if (!rule.use && !typesOf(rule).length) return "it names no events, and no usage to price";
  try {
    for (const filter of [rule.where, rule.use]) if (filter) check(filter);
    fieldsIn([rule.cost, rule.price]);
  } catch (error) {
    return (error as Error).message;
  }
  return undefined;
}

/** Makes rules ready to apply. One that can't be read as one is left out, and told to `warn`. */
export function priceRules(docs: PriceRule[], warn: (message: string) => void): PriceRules {
  const rules = docs.filter((rule) => {
    const why = wrong(rule);
    if (why) warn(`Price rule "${rule._id}" isn't applied: ${why}.`);
    return !why;
  }).sort(first);
  const any = rules.filter((rule) => rule.on === undefined);
  const byType = new Map(
    [...new Set(rules.flatMap(typesOf))].filter((type) => !UNPRICED.has(type)).map((type) => [
      type,
      rules.filter((rule) => rule.on === undefined || typesOf(rule).includes(type)),
    ]),
  );
  const heard = new Set(
    [...byType.keys()].filter((type) => CHANGE.test(type)).map((type) => type.replace(CHANGE, "")),
  );
  return {
    of: ({ type, usage }) => {
      const found = byType.get(type);
      // A rule for entries has nothing to price on an event with none.
      if (found) return usage?.length ? found : found.filter((rule) => !rule.use);
      return usage?.length && !UNPRICED.has(type) ? any : NONE;
    },
    hears: (collection) => heard.has(collection),
  };
}

/** What a rule reads of an event's data, as paths. */
const readBy = ({ where, once, cost, price, spaceIn }: PriceRule): string[] => [
  ...filterPaths(where),
  ...[once, spaceIn].filter((path) => path !== undefined),
  ...[cost, price].flatMap(fieldsIn),
];

/**
 * Whether these rules read a value of `data` that's stored apart (a blob
 * reference in its place): only then is what they read loaded.
 */
export const readsLarge = (rules: PriceRule[], data: Record<string, unknown>): boolean =>
  holdsRef(data) && rules.some((rule) =>
    readBy(rule).some((path) => {
      let at: unknown = data;
      for (const key of path.split(".")) {
        // A list on the way is looked at whole.
        if (Array.isArray(at) || isBlobRef(at)) break;
        if (!at || typeof at !== "object" || !Object.hasOwn(at, key)) return false;
        at = (at as Record<string, unknown>)[key];
      }
      return holdsRef(at);
    })
  );

/** An event's usage, priced, and what an entry holds only if its claim is new. */
export type Priced = {
  usage: UsageEntry[];
  claim?: { entry: UsageEntry; rule: string; value: string };
};

/** What an entry's cost and price become by a rule that matched it (`had`: before it). */
function applied(
  rule: PriceRule,
  had: { cost?: number; price?: number; unpriced?: string[] },
  read: (path: string) => unknown,
) {
  const unpriced = new Set(had.unpriced);
  let { cost, price } = had;
  if (rule.cost !== undefined) {
    // One that can't be worked out leaves what's known of it.
    cost = worth(rule.cost, read) ?? cost;
    if (cost === undefined) unpriced.add("cost");
    else unpriced.delete("cost");
  }
  if (rule.price !== undefined) {
    price = worth(rule.price, read);
    if (price === undefined) unpriced.add("price");
    else {
      unpriced.delete("price");
      if (rule.max !== undefined) price = Math.min(price, rule.max);
    }
  }
  return {
    ...(cost === undefined ? {} : { cost }),
    ...(price === undefined ? {} : { price }),
    ...(unpriced.size ? { unpriced: [...unpriced].sort() } : {}),
  };
}

/** Whose what a rule adds is: its own space's, or the first that the event's data names. */
function spaceOf({ space, spaceIn }: PriceRule, data: Record<string, unknown>) {
  const named = spaceIn === undefined ? [] : [get(data, spaceIn)].flat();
  // A list's marks (`*`, all of them) name none.
  return space ?? named.find((one) => typeof one === "string" && /^[^*-]/.test(one)) as
    | string
    | undefined;
}

/** Without some of its fields. */
const without = <T extends object>(value: T, ...fields: string[]): T =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !fields.includes(key))) as T;

/**
 * An event's usage by the rules it may match (`PriceRules.of`), from its data
 * with every large value in place. Undefined: it stays as it is.
 */
export function pricedBy(
  rules: PriceRule[],
  event: Emitted,
  data: Record<string, unknown>,
  at: string,
): Priced | undefined {
  const here = rules.filter((rule) => !rule.where || matches(data, rule.where));
  if (!here.length) return undefined;
  /** The one that wins among those that match, and those of other installs that gave way. */
  const winner = (matching: PriceRule[]) => {
    const [rule] = matching;
    const clashes = matching.filter((one) => one.install !== rule.install).map((one) => one._id);
    return rule && { rule, by: { rule: rule._id, ...(clashes.length ? { clashes } : {}) } };
  };
  let changed = false;
  const usage = (event.usage ?? []).map((entry): UsageEntry => {
    if (entry.corrects !== undefined || entry.failed) return entry;
    const won = winner(here.filter(({ use }) => use && matches(entry, use)));
    if (!won) return entry;
    changed = true;
    const { rule, by } = won;
    const read = (path: string) =>
      path === "cost" || path === "price"
        ? entry[path]
        : path.startsWith("use.")
        ? get(entry, path.slice(4))
        : get(data, path);
    const set = [
      ...(rule.cost === undefined ? [] : ["cost"]),
      ...(rule.price === undefined ? [] : ["price"]),
    ];
    // Its parts, and what caching saved, were the standard rate's.
    const saved = entry.saved && without(entry.saved, ...set);
    return {
      ...without(entry, "cost", "price", "unpriced", "saved", ...set.map((field) => `${field}s`)),
      ...applied(rule, entry, read),
      ...(saved && Object.keys(saved).length ? { saved } : {}),
      rated: { ...entry.rated, ...Object.fromEntries(set.map((field) => [field, "rule"])) },
      tags: { plugin: rule.plugin, ...entry.tags },
      ...by,
    } as UsageEntry;
  });
  const won = winner(here.filter(({ use }) => !use));
  if (!won) return changed ? { usage } : undefined;
  const { rule, by } = won;
  const value = rule.once === undefined ? undefined : get(data, rule.once);
  // Without a value to tell it by, whether it was charged before isn't known: it isn't charged.
  const known = rule.once === undefined || ["string", "number", "boolean"].includes(typeof value);
  const read = (path: string) =>
    path === "cost" || path === "price" || path.startsWith("use.") ? undefined : get(data, path);
  const space = spaceOf(rule, data);
  const what = CHANGE.test(event.type) ? event.type.replace(CHANGE, "") : undefined;
  const entry: UsageEntry = {
    type: rule.type ?? "plugin",
    subject: rule._id,
    quantities: { count: 1 },
    tags: {
      ...tagsOf(event.actor),
      ...(space === undefined ? {} : { space }),
      plugin: rule.plugin,
      ...(what ? { purpose: what } : {}),
    },
    // What it leaves out is nothing: there was no entry before it.
    ...(known
      ? applied(rule, { price: 0, ...(rule.cost === undefined ? { cost: 0 } : {}) }, read)
      : { unpriced: ["price"] }),
    rated: { cost: "rule", price: "rule" },
    ...by,
    at,
  };
  usage.push(entry);
  return {
    usage,
    ...(rule.once !== undefined && entry.price !== undefined
      ? { claim: { entry, rule: rule._id, value: String(value) } }
      : {}),
  };
}

/** The longest value a claim names as it is: past it, by its hash (a store's key has a limit). */
const LONGEST = 200;

/** What a rule claims for a value, as `sys.once` holds it. */
export async function claimOf(rule: string, value: string): Promise<string> {
  // deno-lint-ignore no-control-regex
  if (value.length <= LONGEST && !/[\u0000-\u001f]/.test(value)) return `${rule}:${value}`;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return `${rule}:#${
    Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")
  }`;
}
