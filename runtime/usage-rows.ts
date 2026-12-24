/**
 * Usage as documents: each entry of an event's `usage` reads as one of the
 * collection `sys.usage`, `{ _id, event, ...entry }`, in every store. `event`
 * is the event's id, and `_id` that id, `#` and the entry's place in the
 * event. They're a way to read the log and nothing else: they appear as the
 * event commits, and nothing writes them.
 *
 * The event narrows what's looked at: its id, for a filter that names entries
 * or their event; for one by time, its own time and its first entry's. Every
 * entry's is between the two, as `stamped` sees to, so an event with one
 * since then has a time since then, and with one until then has a first entry
 * until then. The filter itself still decides, on each entry's `at`.
 */
import type { Doc, Emitted, Event, Filter, UsageEntry } from "./store.ts";

/** The collection events' usage is read as. */
export const USAGE = "sys.usage";

/** An event as it commits, but for its place in the log. */
export type Stamped = Omit<Event, "seq">;

/**
 * An event as it's committed at `now`: with its time, and its entries each
 * dated, no later than it, the earliest first. No entries is no `usage`.
 */
export function stamped({ usage, ...event }: Emitted & { id: string }, now: string): Stamped {
  const at = event.at ?? now;
  return {
    ...event,
    ...(usage?.length
      ? {
        usage: usage.map((entry): UsageEntry =>
          typeof entry.at === "string" && entry.at <= at ? entry : { ...entry, at }
        ).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0),
      }
      : {}),
    at,
  };
}

/** The `_id` of an event's entry at `index`. */
export const usageId = (event: string, index: number): string => `${event}#${index}`;

/** An event's entries as documents. */
export const usageRows = (event: Pick<Event, "id" | "usage">): Doc[] =>
  (event.usage ?? []).map((entry, index) => ({
    ...entry,
    _id: usageId(event.id, index),
    event: event.id,
  }));

/** A condition made of operators (`{ $in: … }`), as opposed to a value to equal. */
const operators = (condition: unknown): condition is Record<string, unknown> =>
  condition !== null && typeof condition === "object" && !Array.isArray(condition);

/** What a filter says of `field` at its top, or in one of its top-level `$and` clauses. */
function* conditions(filter: Filter, field: string): Generator<unknown> {
  if (Object.hasOwn(filter, field)) yield filter[field];
  for (const clause of Array.isArray(filter.$and) ? filter.$and as Filter[] : []) {
    yield* conditions(clause, field);
  }
}

/**
 * The strings a filter keeps `field` to, when it does: equal to one (or
 * `$eq` it), or `$in` a list of them, at its top or in one of its top-level
 * `$and` clauses. Undefined when it doesn't. Either way, what's found must
 * still match the whole filter.
 */
export function pinned(filter: Filter, field: string): string[] | undefined {
  for (const condition of conditions(filter, field)) {
    if (typeof condition === "string") return [condition];
    if (!operators(condition)) continue;
    if (typeof condition.$eq === "string") return [condition.$eq];
    const list = condition.$in;
    if (Array.isArray(list) && list.every((value) => typeof value === "string")) return list;
  }
  return undefined;
}

/**
 * The events a filter over usage can find entries in: these; or all whose
 * time isn't before `since`, nor their first entry's after `until`.
 */
export type Reach = { events?: string[]; since?: string; until?: string };

export function reachOf(filter: Filter): Reach {
  const entries = pinned(filter, "_id")?.map((id) => id.slice(0, Math.max(0, id.lastIndexOf("#"))));
  const events = entries ?? pinned(filter, "event");
  const reach: Reach = events ? { events: [...new Set(events)] } : {};
  for (const condition of conditions(filter, "at")) {
    const by = operators(condition) ? condition : { $eq: condition };
    for (const bound of [by.$eq, by.$gte, by.$gt]) {
      if (typeof bound !== "string") continue;
      if (reach.since === undefined || bound > reach.since) reach.since = bound;
    }
    for (const bound of [by.$eq, by.$lte, by.$lt]) {
      if (typeof bound !== "string") continue;
      if (reach.until === undefined || bound < reach.until) reach.until = bound;
    }
  }
  return reach;
}
