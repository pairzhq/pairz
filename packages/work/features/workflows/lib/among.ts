/** Whether someone is where a list of spaces is seen. Pure. */
import {
  ALL,
  type Everyone,
  GUESTS,
  OUT,
  type Seen,
  sees,
  shared,
} from "pairz/features/spaces/contract";

/** Where someone is: a person's role in the org and their spaces, or an agent's own list (`seen`). */
export type Where = Pick<Everyone["people"][number], "role" | "in" | "seen">;

/** Whether someone is where this list is seen: a card it has goes to them. */
export function among(list: Seen, { role, in: seats, seen }: Where): boolean {
  if (seen) return shared(list, seen).length > 0;
  const spaces = seats.map(({ space }) => space).filter((space) => space !== ALL);
  if (spaces.some((space) => list.includes(space))) return true;
  if (!list.includes(ALL)) return false;
  if (role === "guest") return list.includes(GUESTS);
  // All spaces: everyone in the org, but those only in what's left out.
  return spaces.some((space) => sees(list, space)) ||
    (!!role && (!spaces.length || !list.includes(OUT)));
}
