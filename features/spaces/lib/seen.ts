/**
 * Seen by: the list each thing the org has keeps of who sees it (`in`), and
 * what it says. It names spaces (`["alpha"]`, `["alpha", "beta"]`), or all of
 * them (`"*"`), new ones too, less those left out (`["*", "-", "-hr"]`: the
 * lone `-` says someone is, so what everyone must see is found without
 * reading who), and its guests too, when marked (`["*", "*guests"]`).
 *
 * What's part of something (a chat's messages, a document's versions) keeps
 * no list: it says its **place** (`placeOf`), one string, and so does work
 * (`ctx.in`): the one space that sees it, `"*"`, `"*guests"`, or, when more
 * than one does, the thing itself (`thread:t1`), whose list then says. So
 * changing who sees a long channel doesn't rewrite it.
 */
import type { Doc, Filter, ReadContext, Reshape } from "../../../runtime/mod.ts";

/** Who sees something: spaces, and the marks below. */
export type Seen = string[];

/** All spaces, and new ones. (The org itself has the same name among memberships: `ORG`.) */
export const ALL = "*";
/** Guests too, of what all spaces see. */
export const GUESTS = "*guests";
/** Someone is left out of what all spaces see: each, as `-hr`, comes after. */
export const OUT = "-";

/** How a list says `space` is left out. */
export const without = (space: string): string => `${OUT}${space}`;

/**
 * Whether a space's id, or the mark that leaves it out, is a Personal space's (`personal:ana`,
 * `space.personal`): one person's own, so leaving it out leaves nobody else without.
 */
export const isPersonal = (one: string): boolean => /^-?personal:/.test(one);

const isMark = (one: string) => one === ALL || one === GUESTS || one.startsWith(OUT);

/** The spaces a list names: not its marks. */
export const spacesOn = (list: Seen): string[] => list.filter((one) => !isMark(one));

/** The one space a list names, when that's all it says. */
export const only = (list: Seen): string | undefined =>
  list.length === 1 && !isMark(list[0]) ? list[0] : undefined;

/** Whether a space sees what has this list: it's named, or all are and it isn't left out. */
export const sees = (list: Seen, space: string): boolean =>
  list.includes(space) || (list.includes(ALL) && !list.includes(without(space)));

/** The spaces of `a` that see `b` too; `*`, when all see both. None: no space sees both. */
export const shared = (a: Seen, b: Seen): string[] => [
  ...(a.includes(ALL) && b.includes(ALL) ? [ALL] : []),
  ...new Set([...a, ...b].filter((one) => !isMark(one) && sees(a, one) && sees(b, one))),
];

/** What `space` sees, as a condition on `in`: its own, and what all spaces see unless it's left out. */
export const seenIn = (space: string): Filter => ({ $in: [space, ALL], $ne: without(space) });

/**
 * What a page lists, as a filter: a space's, what it sees; the org's (`"*"`), all its reader sees
 * but what's kept in Personal spaces (their ids start so, `space.personal`).
 */
export const listedAt = (place: string): Filter =>
  place === ALL
    ? { in: { $not: { $elemMatch: { $regex: "^personal:" } } } }
    : { in: seenIn(place) };

/**
 * What's used where something with this list is (its skills, its apps), as a filter: what every
 * space on it sees, whoever is asking there. Guests aside: what's used isn't told.
 */
export function usedIn(list: Seen): Filter {
  const each = list.filter((one) => one === ALL || !isMark(one))
    .map((one): Filter => ({ in: one === ALL ? { $in: [ALL], $ne: OUT } : seenIn(one) }));
  return each.length > 1 ? { $and: each } : each[0] ?? { in: { $in: [] } };
}

/** Who sees what has one of these lists, or the other. */
export function either(a: Seen, b: Seen): Seen {
  const list = [...a, ...b];
  // Left out of both, or of the one that says all.
  const left = (one: string) =>
    [a, b].every((each) => !each.includes(ALL) || each.includes(one)) &&
    !list.includes(one.slice(OUT.length));
  return tidy(list.filter((one) => one === OUT || !one.startsWith(OUT) || left(one))) ?? a;
}

/** The name a thing goes by where it's its own place: `thread:t1`. */
export const placeKey = (on: string, id: string): string => `${on}:${id}`;

/**
 * Where what's part of a thing is, and work in it: what its list says, when that's one thing;
 * else the thing itself.
 */
export function placeOf(on: string, doc: { _id: string; in: Seen }): string {
  const list = doc.in;
  if (list.length === 1) return list[0];
  if (list.length === 2 && list.includes(ALL) && list.includes(GUESTS)) return GUESTS;
  return placeKey(on, doc._id);
}

/** The collection and id of a place that's a thing of its own (`thread:t1`), among those shared. */
export function thingAt(
  place: string,
  ctx: Pick<ReadContext, "resources">,
): { on: string; id: string } | undefined {
  const at = place.indexOf(":");
  const on = place.slice(0, at);
  const shared = (ctx.resources.shared ?? {}) as Record<string, { list?: boolean }>;
  return at > 0 && Object.hasOwn(shared, on) && shared[on].list
    ? { on, id: place.slice(at + 1) }
    : undefined;
}

/**
 * What's listed where work is: a space's or the org's (`listedAt`); in a channel several spaces
 * see, all that the work there sees, as its rule says.
 */
export const listedFrom = (place: string, ctx: Pick<ReadContext, "resources">): Filter =>
  listedAt(thingAt(place, ctx) ? ALL : place);

/** Who sees what's at a place: itself, when it's a space or a mark; a thing's own list. None: it's gone. */
export async function listOf(
  place: string,
  ctx: Pick<ReadContext, "db" | "resources">,
): Promise<Seen> {
  if (place === GUESTS) return [ALL, GUESTS];
  const thing = thingAt(place, ctx);
  if (!thing) return [place];
  const doc = await ctx.db.collection<{ _id: string; in?: Seen }>(thing.on).findOne({
    _id: thing.id,
  });
  const list = doc?.in ?? [];
  // A thread of a channel several spaces see says the channel: what that says.
  return list.length === 1 && list[0] !== place && thingAt(list[0], ctx)
    ? await listOf(list[0], ctx)
    : list;
}

/** A list as it's kept: each once, marks that say nothing gone. Undefined: it isn't one. */
export function tidy(list: readonly string[]): Seen | undefined {
  const given = new Set(list.filter((one) => one && one !== OUT));
  const named = [...given].filter((one) => !isMark(one)).sort();
  if (!given.has(ALL)) return given.size === named.length && named.length ? named : undefined;
  const out = [...given].filter((one) => one.startsWith(OUT) && !named.includes(one.slice(1)))
    .sort();
  // Guests see it all the same where it names their space.
  return [
    ALL,
    ...(given.has(GUESTS) ? [GUESTS] : []),
    ...(out.some((one) => !isPersonal(one)) ? [OUT] : []),
    ...out,
    ...named,
  ];
}

/** A list with `space` on it: named, or no longer left out of what all spaces see. */
export const joining = (list: Seen, space: string): Seen =>
  tidy([
    ...list.filter((one) => one !== without(space)),
    ...(list.includes(ALL) ? [] : [space]),
  ]) ?? list;

/** A list without `space`: no longer named, and left out of what all spaces see. None left: empty. */
export const leaving = (list: Seen, space: string): Seen =>
  tidy([
    ...list.filter((one) => one !== space),
    ...(list.includes(ALL) ? [without(space)] : []),
  ]) ?? [];

/**
 * A collection that said the one space it was in, up to rc.134, made to keep a list (`reshapes`);
 * and back, each where its list says first.
 */
export const listing = (collection: string, field = "in"): Reshape => ({
  collection,
  doc: ({ _id, [field]: at, ...doc }) =>
    typeof at === "string" ? { ...doc, _id, in: [at] } : undefined,
  back: ({ _id, in: list, ...doc }) =>
    Array.isArray(list) ? { ...doc, _id, [field]: list[0] } : undefined,
});
