/**
 * Which spaces a variable is in, by its list (`in`, spaces' lib/seen.ts):
 * those it names, or every shared space but those left out. Never a Personal
 * space it doesn't name (see collections/envVar.ts). Pure.
 */
import type { Filter } from "../../../runtime/mod.ts";
import { isPersonal, only, type Seen, sees, shared, usedIn } from "../../spaces/contract.ts";

/** What something with this list is given, as a filter: what each of its spaces has. */
export function hadIn(list: Seen): Filter {
  const one = only(list);
  return one !== undefined && isPersonal(one) ? { in: one } : usedIn(list);
}

/** Whether a space has what has this list. */
export const has = (list: Seen, space: string): boolean =>
  isPersonal(space) ? list.includes(space) : sees(list, space);

/** The spaces that would have both; `*`, when all would. */
export const both = (a: Seen, b: Seen): string[] =>
  shared(a, b).filter((space) => !isPersonal(space) || (a.includes(space) && b.includes(space)));
