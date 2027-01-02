/**
 * An install's list (`in`) and its parts': they're made for the same spaces,
 * and go with it as it changes (`plugin.seen`). One somebody gave a list of
 * its own, by its own Seen by, keeps that.
 */
import type { Context } from "pairz";
import {
  ALL,
  allSee,
  GUESTS,
  inEither,
  OUT,
  type Seen,
  tidy,
} from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import type { PartKind } from "./kinds/kind.ts";
import { forget, hashOf, installsIn, put } from "./record.ts";
import { recorded } from "./settle.ts";

/** A list, guests aside. */
const bare = (list: Seen): Seen =>
  list.filter((one) => list.includes(ALL) ? one === ALL || one.startsWith(OUT) : one !== GUESTS);

/**
 * What a part's list becomes as the one it was made for changes from `was` to `now`; undefined,
 * somebody gave it its own. One that guests see where its install isn't for them, or the other way
 * round, stays so.
 */
export function following(its: Seen, was: Seen, now: Seen): Seen | undefined {
  if (bare(its).join() !== bare(was).join()) return undefined;
  if (its.includes(GUESTS) === was.includes(GUESTS)) return now;
  const plain = bare(now);
  return its.includes(GUESTS) && plain.includes(ALL) ? tidy([...plain, GUESTS]) : plain;
}

/** Who sees a part; undefined once it's gone. */
const listOf = async (ctx: Context, kind: PartKind, id: string): Promise<Seen | undefined> =>
  kind.seen
    ? await kind.seen(ctx, id)
    : (await ctx.as().db.collection<{ in: Seen }>(kind.of!).findOne({ _id: id }))?.in;

/** The other installs that use a part: one that was there as they came, or an agent of the app's. */
export const usersOf = async (
  ctx: Context,
  { kind }: PartKind,
  id: string,
  self?: string,
): Promise<Install[]> =>
  (await installsIn(ctx.as(), { _id: { $ne: self } }))
    .filter((one) => Object.values(one.parts[kind] ?? {}).includes(id));

/** A part's list, changed as the one it was made for does. */
export async function follow(ctx: Context, kind: PartKind, id: string, was: Seen, now: Seen) {
  const its = await listOf(ctx, kind, id);
  const next = its && following(its, was, now);
  if (next && next.join() !== its.join()) {
    await ctx.call("seen.set", { on: kind.of, id, in: next });
  }
}

/**
 * Brings an install's parts to who has it from now on, and says so on the record. One that was
 * there before it, and isn't for all of them, is missing from then on: an update brings theirs.
 */
export async function show(ctx: Context, record: Install, now: Seen): Promise<void> {
  const was = record.in;
  record.in = now;
  for (const [kind, key] of recorded(record)) {
    const id = record.parts[kind.kind]![key];
    const found = record.found[kind.kind]?.[key];
    if (kind.show) {
      await kind.show(ctx, id, now);
      put(record.hashes, kind.kind, key, await hashOf(await kind.read(ctx, id, now)));
    } else if (found === true) {
      const its = await listOf(ctx, kind, id);
      if (its && !allSee(now, its)) forget(record, kind.kind, key);
    } else {
      // For who else uses it, and who had it before, as ever.
      const others = (await usersOf(ctx, kind, id, record._id)).map((one) => one.in);
      const over = (list: Seen) => [...others, ...(found ? [found] : [])].reduce(inEither, list);
      await follow(ctx, kind, id, over(was), over(now));
    }
  }
}
