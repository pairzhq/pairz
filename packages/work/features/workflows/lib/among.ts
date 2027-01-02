/** Who's where a list of spaces is seen: two lists that meet, and whether someone is there. Pure. */
import {
  ALL,
  type Everyone,
  GUESTS,
  OUT,
  type Seen,
  sees,
  spacesOn,
} from "pairz/features/spaces/contract";

/** Whether a space may see what has either list. */
export const meet = (a: Seen, b: Seen): boolean =>
  (a.includes(ALL) && b.includes(ALL)) || spacesOn(a).some((space) => sees(b, space)) ||
  spacesOn(b).some((space) => sees(a, space));

/** Where someone is: a person's role in the org and their spaces, or an agent's own list (`seen`). */
export type Where = Pick<Everyone["people"][number], "role" | "in" | "seen">;

/** Whether someone is where this list is seen: a card it has goes to them. */
export function among(list: Seen, { role, in: seats, seen }: Where): boolean {
  if (seen) return meet(list, seen);
  const spaces = seats.map(({ space }) => space).filter((space) => space !== ALL);
  if (spaces.some((space) => list.includes(space))) return true;
  if (!list.includes(ALL)) return false;
  if (role === "guest") return list.includes(GUESTS);
  // All spaces: everyone in the org, but those only in what's left out.
  return spaces.some((space) => sees(list, space)) ||
    (!!role && (!spaces.length || !list.includes(OUT)));
}
