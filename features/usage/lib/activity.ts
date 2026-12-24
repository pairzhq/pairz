/**
 * What was done, as `usage.activity` answers it: the kinds of item, a turn's
 * model calls, and how uses gather into them (see
 * actions/usage.activity.ts).
 */
import type { Context, Filter } from "../../../runtime/mod.ts";
import type { UsageRecord } from "../collections/usage.ts";
import { byTypes, type Categories, UPKEEP } from "./categories.ts";
import { named } from "./names.ts";
import { type Quantities, round } from "./rate.ts";
import { categoriesOf } from "./settings.ts";
import { pricesOnly, sight } from "./sight.ts";

export type ActivityKind = "turn" | "model" | "session" | "computer" | "app" | "plugin" | "other";

/** A model call in a turn. */
export type ActivityCall = {
  _id: string;
  type: string;
  subject: string;
  quantities: Quantities;
  price?: number;
  cost?: number;
  saved?: { price?: number; cost?: number };
  unpriced?: string[];
  paid?: string;
  at: string;
};

export type ActivityItem = {
  kind: ActivityKind;
  /** Stable among the answers: the turn, or what it was grouped by. */
  id: string;
  /** Its first record's time and its last's. */
  first: string;
  last: string;
  /** What it was charged; staff: what it cost too. */
  price: number;
  cost?: number;
  saved: { price: number; cost?: number };
  quantities: Quantities;
  /** Records counted, and how many of them nothing priced. */
  uses: number;
  unpriced: number;
  /** What it was for: thread, agent, space, person, purpose, computer, session, app, plugin, paid… */
  tags: Record<string, string>;
  /** A conversation's upkeep: what it was for (`history`, `memory`…). */
  purposes?: string[];
  /** A turn's main model; a session's or a day's subject (a computer's size, its disk). */
  subject?: string;
  type?: string;
  calls?: ActivityCall[];
};

/** Summed for every item: tokens, computers' and apps' units. */
const UNITS = [
  "input",
  "output",
  "cached",
  "cacheWrite",
  "reasoning",
  "seconds",
  "minutes",
  "calls",
  "requests",
  "vcpuSeconds",
  "gibSeconds",
  "gbHours",
];

/** A turn's calls read at most, in all. */
const MAX_CALLS = 2_000;

type Group = Record<string, unknown> & { _id: Record<string, unknown> };

const day = { $substr: ["$at", 0, 10] } as const;

/** Sums of what `match` holds by `key`, and by what went unpriced (as totals sum them). */
const pipeline = (match: Filter, key: Record<string, unknown>) => [
  { $match: match },
  {
    $group: {
      _id: { ...key, _unpriced: "$unpriced" },
      first: { $min: "$at" },
      last: { $max: "$at" },
      cost: { $sum: "$cost" },
      price: { $sum: "$price" },
      savedCost: { $sum: "$saved.cost" },
      savedPrice: { $sum: "$saved.price" },
      n: { $count: {} },
      ...Object.fromEntries(UNITS.map((unit) => [unit, { $sum: `$quantities.${unit}` }])),
    },
  },
];

/** Groups folded into items by their key (what went unpriced apart), each of `kind`. */
function fold(kind: ActivityKind, groups: Group[]): ActivityItem[] {
  const out = new Map<string, ActivityItem>();
  for (const group of groups) {
    const { _unpriced, ...key } = group._id;
    const id = `${kind}:${JSON.stringify(key)}`;
    const tags = Object.fromEntries(
      Object.entries(key).filter(([name, v]) =>
        typeof v === "string" && !["day", "subject", "type"].includes(name)
      ),
    ) as Record<string, string>;
    const item = out.get(id) ?? {
      kind,
      id,
      first: group.first as string,
      last: group.last as string,
      price: 0,
      saved: { price: 0, cost: 0 },
      quantities: {},
      uses: 0,
      unpriced: 0,
      tags,
      ...(typeof key.subject === "string" ? { subject: key.subject } : {}),
      ...(typeof key.type === "string" ? { type: key.type } : {}),
      cost: 0,
    };
    item.cost = round(item.cost! + Number(group.cost ?? 0));
    item.price = round(item.price + Number(group.price ?? 0));
    item.saved.price = round(item.saved.price + Number(group.savedPrice ?? 0));
    item.saved.cost = round(item.saved.cost! + Number(group.savedCost ?? 0));
    for (const unit of UNITS) {
      const n = Number(group[unit] ?? 0);
      if (n) item.quantities[unit] = round((item.quantities[unit] ?? 0) + n);
    }
    item.uses += Number(group.n);
    if (Array.isArray(_unpriced) && _unpriced.length) item.unpriced += Number(group.n);
    if ((group.first as string) < item.first) item.first = group.first as string;
    if ((group.last as string) > item.last) item.last = group.last as string;
    out.set(id, item);
  }
  return [...out.values()];
}

/**
 * A conversation's upkeep, one item a day: its purposes and people (grouped
 * apart) folded together, saying what it was for (`purposes`). Whoever's
 * message set it going, it's the conversation's.
 */
function upkeep(items: ActivityItem[]): ActivityItem[] {
  const out = new Map<string, ActivityItem>();
  for (const item of items) {
    const t = item.tags;
    if (item.kind !== "model" || !t.thread || (t.agent && !UPKEEP.includes(t.purpose))) {
      out.set(item.id, item);
      continue;
    }
    const key = `model:${JSON.stringify([t.thread, t.space, t.paid, item.first.slice(0, 10)])}`;
    const had = out.get(key);
    const purposes = t.purpose ? [t.purpose] : [];
    if (!had) {
      const { purpose: _purpose, agent: _agent, person, ...tags } = t;
      out.set(key, {
        ...item,
        id: key,
        tags: { ...tags, ...(person ? { person } : {}) },
        purposes,
      });
      continue;
    }
    if (had.tags.person !== t.person) delete had.tags.person;
    had.purposes = [...new Set([...had.purposes ?? [], ...purposes])].sort();
    had.price = round(had.price + item.price);
    if (had.cost !== undefined) had.cost = round(had.cost + (item.cost ?? 0));
    had.saved.price = round(had.saved.price + item.saved.price);
    if (had.saved.cost !== undefined) {
      had.saved.cost = round(had.saved.cost + (item.saved.cost ?? 0));
    }
    for (const [unit, n] of Object.entries(item.quantities)) {
      had.quantities[unit] = round((had.quantities[unit] ?? 0) + (n ?? 0));
    }
    had.uses += item.uses;
    had.unpriced += item.unpriced;
    if (item.first < had.first) had.first = item.first;
    if (item.last > had.last) had.last = item.last;
  }
  return [...out.values()];
}

/** A turn's calls, its main model (the one charged most, else most used) and whose it was. */
function filled(item: ActivityItem, calls: UsageRecord[], costs: boolean): ActivityItem {
  const by = new Map<string, number>();
  for (const call of calls) {
    // A model's: what it searched with isn't.
    if (call.type !== "llm") continue;
    by.set(
      call.subject,
      (by.get(call.subject) ?? 0) + (call.price ?? 0) * 1e9 +
        (call.quantities.input ?? 0) + (call.quantities.output ?? 0),
    );
  }
  const main = [...by].sort((a, b) => b[1] - a[1])[0]?.[0];
  const tags = calls.find((c) => c.tags)?.tags ?? {};
  const paid = calls.every((c) => c.tags?.paid && c.tags.paid === calls[0].tags?.paid)
    ? calls[0]?.tags?.paid
    : undefined;
  return {
    ...item,
    ...(main ? { subject: main } : {}),
    tags: {
      ...Object.fromEntries(
        ["thread", "agent", "space", "person"].flatMap((name) =>
          tags[name] ? [[name, tags[name]]] : []
        ),
      ),
      ...item.tags,
      ...(paid ? { paid } : {}),
    },
    calls: calls.map((r) => {
      const saved = r.saved && (costs ? r.saved : { price: r.saved.price });
      return {
        _id: r._id,
        type: r.type,
        subject: r.subject,
        quantities: r.quantities,
        ...(r.price !== undefined ? { price: r.price } : {}),
        ...(costs && r.cost !== undefined ? { cost: r.cost } : {}),
        ...(saved && Object.values(saved).some((v) => v !== undefined) ? { saved } : {}),
        ...(r.unpriced?.length ? { unpriced: r.unpriced } : {}),
        ...(r.tags?.paid ? { paid: r.tags.paid } : {}),
        at: r.at,
      };
    }),
  };
}

/** What each kind of item is grouped by, and what it holds. */
function kinds(base: Filter, categories: Categories) {
  const agents = categories.agents ?? [];
  const computers = categories.computers ?? [];
  const apps = categories.apps ?? [];
  const type = (types: string[]) => ({ type: { $in: types } });
  const and = (...parts: Filter[]): Filter => ({ $and: [base, ...parts] });
  return {
    turn: [and({ "tags.turn": { $exists: true } }), { turn: "$tags.turn" }],
    model: [
      and(type(agents), { "tags.turn": { $exists: false } }),
      {
        thread: "$tags.thread",
        agent: "$tags.agent",
        purpose: "$tags.purpose",
        space: "$tags.space",
        person: "$tags.person",
        paid: "$tags.paid",
        day,
      },
    ],
    session: [
      and(type(computers), { "tags.session": { $exists: true } }),
      {
        computer: "$tags.computer",
        session: "$tags.session",
        subject: "$subject",
        space: "$tags.space",
        person: "$tags.person",
      },
    ],
    computer: [
      and(type(computers), { "tags.session": { $exists: false } }),
      {
        computer: "$tags.computer",
        subject: "$subject",
        space: "$tags.space",
        person: "$tags.person",
        day,
      },
    ],
    app: [and(type(apps)), {
      app: "$tags.app",
      space: "$tags.space",
      person: "$tags.person",
      day,
    }],
    plugin: [
      and({
        type: { $nin: [...agents, ...computers, ...apps] },
        "tags.plugin": { $exists: true },
      }),
      {
        plugin: "$tags.plugin",
        space: "$tags.space",
        person: "$tags.person",
        day,
      },
    ],
    other: [
      and({
        type: { $nin: [...agents, ...computers, ...apps] },
        "tags.plugin": { $exists: false },
      }),
      { type: "$type", subject: "$subject", person: "$tags.person", day },
    ],
  } as Record<ActivityKind, [Filter, Record<string, unknown>]>;
}

export async function activity(
  ctx: Context,
  input: { filter?: Filter; limit?: number },
): Promise<{
  items: ActivityItem[];
  more: boolean;
  names: Record<string, Record<string, { name: string; owner?: string }>>;
  all: boolean;
  costs: boolean;
}> {
  const { all, costs, mine } = await sight(ctx);
  if (!costs) pricesOnly(input);
  const limit = input.limit ?? 30;
  const categories = categoriesOf(ctx);
  // Things done only, not corrections or calls that failed; yours unless you run it.
  const base: Filter = {
    ...byTypes(input.filter ?? {}, categories),
    corrects: { $exists: false },
    failed: { $exists: false },
    ...mine,
  };
  // Uses are read as the system, within what the caller sees.
  const usage = ctx.as().db.collection<UsageRecord>("usage");
  const found = upkeep(
    (await Promise.all(
      Object.entries(kinds(base, categories)).map(async ([kind, [match, key]]) =>
        fold(kind as ActivityKind, await usage.aggregate<Group>(pipeline(match, key)))
      ),
    )).flat(),
  ).sort((a, b) => a.last < b.last ? 1 : a.last > b.last ? -1 : 0);
  const shown = found.slice(0, limit);

  // The turns' calls, filtered as they were found.
  const turns = shown.filter((item) => item.kind === "turn").map((item) => item.tags.turn);
  const calls = turns.length
    ? await usage.find({ $and: [base, { "tags.turn": { $in: turns } }] }, {
      sort: { at: 1 },
      limit: MAX_CALLS,
    })
    : [];
  const byTurn = new Map<string, UsageRecord[]>();
  for (const call of calls) {
    const turn = call.tags?.turn ?? "";
    byTurn.set(turn, [...byTurn.get(turn) ?? [], call]);
  }
  const items = shown.map((item) => {
    const done = item.kind === "turn"
      ? filled(item, byTurn.get(item.tags.turn) ?? [], costs)
      : item;
    if (costs) return done;
    const { cost: _cost, saved, ...rest } = done;
    return { ...rest, saved: { price: saved.price } };
  });

  const names = await named(ctx, {
    "tags.thread": items.map((item) => item.tags.thread),
    "tags.space": items.map((item) => item.tags.space),
    "tags.computer": items.map((item) => item.tags.computer),
    "tags.app": items.map((item) => item.tags.app),
    "tags.plugin": items.map((item) => item.tags.plugin),
  });
  return { items, more: found.length > limit, names, all, costs };
}
