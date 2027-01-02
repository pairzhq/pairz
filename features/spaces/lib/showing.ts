/** Who may change who sees something (`seen.set`). Pure. */
import { ORG, type Reach, type Verb } from "./reach.ts";
import { ALL, GUESTS, OUT, type Seen, spacesOn } from "./seen.ts";

/** Whether `reach` may (`verb`) in every space a list says: what all spaces see, who runs the org. */
export const mayAll = (reach: Reach, list: Seen, verb: Verb): boolean =>
  !!reach.get(ORG)?.can.has("manage") ||
  (!list.includes(ALL) && !list.includes(GUESTS) && !!list.length &&
    list.every((space) => !!reach.get(space)?.can.has(verb)));

/**
 * Whether the only change is in spaces the caller manages, so it changes those alone: taken off,
 * and, where it `joins` (an agent the org has for all its spaces, or the app declares: who
 * manages it stays as it was), brought in.
 */
export function onlyTheirs(reach: Reach, before: Seen, after: Seen, joins = false): boolean {
  const named = (list: Seen) => new Set(spacesOn(list));
  const out = (list: Seen) =>
    new Set(list.filter((one) => one.startsWith(OUT) && one !== OUT).map((one) => one.slice(1)));
  const [was, is] = [named(before), named(after)];
  const [kept, left] = [out(before), out(after)];
  const marks = (list: Seen) => [ALL, GUESTS].map((mark) => list.includes(mark)).join();
  if ((!after.length && !joins) || marks(before) !== marks(after)) return false;
  const less = (one: Set<string>, other: Set<string>) => [...one].filter((s) => !other.has(s));
  const come = [...less(is, was), ...less(kept, left)];
  const gone = [...less(was, is), ...less(left, kept)];
  return (joins || !come.length) && come.length + gone.length > 0 &&
    [...come, ...gone].every((space) => !!reach.get(space)?.can.has("manage"));
}
