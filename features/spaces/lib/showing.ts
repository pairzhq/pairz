/** Who may change who sees something (`seen.set`). Pure. */
import { ORG, type Reach, type Verb } from "./reach.ts";
import { ALL, GUESTS, OUT, type Seen, spacesOn } from "./seen.ts";

/** Whether `reach` may (`verb`) in every space a list says: what all spaces see, who runs the org. */
export const mayAll = (reach: Reach, list: Seen, verb: Verb): boolean =>
  !!reach.get(ORG)?.can.has("manage") ||
  (!list.includes(ALL) && !list.includes(GUESTS) && !!list.length &&
    list.every((space) => !!reach.get(space)?.can.has(verb)));

/** Whether the only change is a space taken off by who manages it: it changes that space alone. */
export function leaves(reach: Reach, before: Seen, after: Seen): boolean {
  const named = (list: Seen) => new Set(spacesOn(list));
  const out = (list: Seen) =>
    new Set(list.filter((one) => one.startsWith(OUT) && one !== OUT).map((one) => one.slice(1)));
  const [was, is] = [named(before), named(after)];
  const [kept, left] = [out(before), out(after)];
  const marks = (list: Seen) => [ALL, GUESTS].map((mark) => list.includes(mark)).join();
  if (!after.length || marks(before) !== marks(after)) return false;
  if ([...is].some((space) => !was.has(space)) || [...kept].some((space) => !left.has(space))) {
    return false;
  }
  const gone = [
    ...[...was].filter((space) => !is.has(space)),
    ...[...left].filter((space) => !kept.has(space)),
  ];
  return !!gone.length && gone.every((space) => !!reach.get(space)?.can.has("manage"));
}
