/**
 * What a space has once (a skill by a name, a variable, a plugin): whether one for some spaces would
 * be there beside another, and in which, for whoever makes it, or shows it to more, to be told.
 */
import type { ReadContext } from "../../../runtime/mod.ts";
import { PERSONAL } from "./personal.ts";
import { ALL, inBoth, type Seen } from "./seen.ts";

/** Where there'd be two: the others, whether all spaces would have both, and by name those that would. */
export type Clash<T> = { others: T[]; all: boolean; spaces: string[] };

/**
 * Which of `others` a space on `list` has already; undefined, none. `both` says which spaces have
 * what two lists say, for what isn't had everywhere it's seen.
 */
export async function clashOf<T extends { in: Seen }>(
  { db }: Pick<ReadContext, "db">,
  list: Seen,
  others: T[],
  both = inBoth,
): Promise<Clash<T> | undefined> {
  const met = others.map((one) => ({ one, at: both(list, one.in) })).filter(({ at }) => at.length);
  if (!met.length) return undefined;
  const at = [...new Set(met.flatMap((one) => one.at))];
  const spaces = await db.collection<{ name: string; kind: string }>("space").find(
    { _id: { $in: at } },
    { sort: { name: 1 } },
  );
  return {
    others: met.map(({ one }) => one),
    all: at.includes(ALL),
    spaces: spaces.map(({ name, kind }) => kind === PERSONAL ? "a Personal space" : name),
  };
}
