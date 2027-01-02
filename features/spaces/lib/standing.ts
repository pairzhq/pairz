/**
 * What someone's reach (reach.ts) lets them do with what keeps a list of who sees it (seen.ts). Two
 * filters say it all, so one document and a whole collection are asked the same way:
 *
 * - **Somewhere:** it's read where a space they're in sees it, and worked on where they may write
 *   in one. What all spaces see counts as theirs, unless every space they're in is left out of it.
 * - **Everywhere:** it's made, taken away, managed and shown to others by who may in every space
 *   on its list; what all spaces see, by who runs the org.
 *
 * Pure.
 */
import { type Filter, matches } from "../../../runtime/mod.ts";
import type { Reach, Verb } from "./reach.ts";
import { ALL, isAll, OUT, outOf, type Seen, spacesOn, without } from "./seen.ts";

/** What of a list names one of these places. */
export const naming = (places: string[]): Filter => ({ in: { $in: places } });

/** Whether `reach` is that of who runs the org. */
export const runs = (reach: Reach): boolean => !!reach.get(ALL)?.can.has("manage");

/** Lists made of a reach, by verb: a reach is kept, so they're made once each. */
const made = new WeakMap<Reach, Map<Verb, readonly string[]>>();

/** The spaces where `verb` is allowed, and the marks of what all spaces see. Shared: never change it. */
export function where(reach: Reach, verb: Verb): string[] {
  let lists = made.get(reach);
  if (!lists) made.set(reach, lists = new Map());
  let list = lists.get(verb);
  if (!list) {
    list = Object.freeze(
      [...reach].filter(([, r]) => !r.on && r.can.has(verb)).map(([key]) => key),
    );
    lists.set(verb, list);
  }
  return list as string[];
}

/** The spaces alone where `verb` is allowed. */
export const spacesWhere = (reach: Reach, verb: Verb): string[] =>
  where(reach, verb).filter((key) => !isAll(key));

/**
 * The spaces they're in where `verb` is allowed, which being left out of "all spaces" is said of:
 * not their own Personal space, nor one they only read because the public does. Who runs the org is
 * left out of nothing.
 */
export const spacesIn = (reach: Reach, verb: Verb): string[] =>
  runs(reach) ? [] : spacesWhere(reach, verb).filter((key) => {
    const { open, own } = reach.get(key)!;
    return !open && !own;
  });

/** What's seen at one of these places, and, when all spaces see it, not left out of each of `spaces`. */
export function somewhere(places: string[], spaces: string[]): Filter {
  if (!spaces.length || !places.some(isAll)) return naming(places);
  if (spaces.length === 1) return { in: { $in: places, $ne: without(spaces[0]) } };
  const open = [OUT, ...spaces.map(without)].map((mark): Filter => ({ in: { $ne: mark } }));
  return { $and: [naming(places), { $or: open }] };
}

/**
 * What they read, or work on, by its list. Either way, what all spaces see is as they read it:
 * nobody works on what they don't see. What names a space the public reads is anyone's.
 */
export function theirs(reach: Reach, verb: "read" | "write"): Filter {
  const places = where(reach, verb);
  const open = places.filter((key) => reach.get(key)!.open);
  const rule = somewhere(places, spacesIn(reach, "read"));
  return open.length ? { $or: [rule, naming(open)] } : rule;
}

/** What's seen at these places and nowhere else, by the list `field` says. */
export const everywhere = (places: string[], field = "in"): Filter => ({
  [field]: { $in: places, $not: { $elemMatch: { $nin: places } } },
});

/** Whether they may in every space a list says. */
export const mayAll = (reach: Reach, list: Seen, verb: Verb): boolean =>
  runs(reach) || matches({ in: list }, everywhere(spacesWhere(reach, verb)));

/** What they may do with what has this list. */
export const verbsOn = (list: Seen, reach: Reach): Set<Verb> =>
  new Set<Verb>([
    ...(["read", "write"] as const).filter((verb) => matches({ in: list }, theirs(reach, verb))),
    ...(mayAll(reach, list, "manage") ? ["manage" as const] : []),
  ]);

/**
 * Whether a change of list is only in spaces they manage, so it changes those alone: taken off,
 * and, where it `joins` (an agent the org has for all its spaces, or the app declares: who
 * manages it stays as it was), brought in.
 */
export function onlyTheirs(reach: Reach, before: Seen, after: Seen, joins = false): boolean {
  const marks = (list: Seen) => list.filter(isAll).join();
  if ((!after.length && !joins) || marks(before) !== marks(after)) return false;
  const named = (list: Seen) => new Set(spacesOn(list));
  const out = (list: Seen) => new Set(outOf(list));
  const [was, is, kept, left] = [named(before), named(after), out(before), out(after)];
  const come = [...is.difference(was), ...kept.difference(left)];
  const gone = [...was.difference(is), ...left.difference(kept)];
  return (joins || !come.length) && come.length + gone.length > 0 &&
    [...come, ...gone].every((space) => !!reach.get(space)?.can.has("manage"));
}
