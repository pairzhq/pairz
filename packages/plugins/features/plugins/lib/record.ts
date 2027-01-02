/**
 * An install's record: where it is, what tells one version of a part from
 * another, and what it keeps of each part.
 */
import { type Context, type Filter, type FindOptions, matches } from "pairz";
import { ALL, type Seen, seenIn, shared, spacesOn, usedIn } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import type { KindName } from "./kinds/kind.ts";
import type { Plugin } from "./plugin.ts";

/** The id of an install made for these spaces: `<plugin>@<space>`, or `<plugin>@org`, for all of them. */
export const installId = (plugin: string, list: Seen): string =>
  `${plugin}@${list.includes(ALL) ? "org" : spacesOn(list)[0]}`;

export const installsOf = (ctx: Pick<Context, "db">) => ctx.db.collection<Install>("pluginInstall");

/** The installs there are: not what one that was removed left. */
export const installsIn = async (
  ctx: Pick<Context, "db">,
  where: Filter,
  options?: FindOptions,
): Promise<Install[]> =>
  await installsOf(ctx).find({ ...where, state: { $ne: "removed" } }, options);

/** Those a space has; in `*`, those for all spaces, whichever are left out. */
export const at = (space: string): Filter => ({ in: space === ALL ? ALL : seenIn(space) });

/** The install of a plugin in a space, or for all of them (`*`): there's one at most. */
export const installAt = async (
  ctx: Pick<Context, "db">,
  plugin: string,
  space: string,
): Promise<Install | null> => (await installsIn(ctx, { plugin, ...at(space) }))[0] ?? null;

/** Whether every space on a list has what has another one. */
export const allHave = (list: Seen, its: Seen): boolean => matches({ in: its }, usedIn(list));

/** Another install of a plugin that some space on a list has, and the spaces that would have both. */
export const clashing = async (
  ctx: Pick<Context, "as">,
  plugin: string,
  list: Seen,
  self?: string,
): Promise<{ in: Seen; both: string[] }[]> =>
  (await installsIn(ctx.as(), { plugin, ...(self ? { _id: { $ne: self } } : {}) }))
    .map((one) => ({ in: one.in, both: shared(one.in, list) })).filter(({ both }) => both.length);

/** JSON with its keys in one order, so equal values read the same. */
export const plain = (value: unknown): string =>
  JSON.stringify(
    value,
    (_key, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1))
        : v,
  ) ?? "";

/** What tells one value from another: 32 hex digits. */
export async function hashOf(value: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain(value)));
  return [...new Uint8Array(bytes)].slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

const digests = new WeakMap<Plugin, Promise<string>>();

/** What tells an exact version of a plugin from any other, whatever it says it is: its files. */
export function digestOf(plugin: Plugin): Promise<string> {
  const known = digests.get(plugin) ?? hashOf(plugin.files);
  digests.set(plugin, known);
  return known;
}

/** Keeps something of a part's, by its kind, then its key. */
export function put<T>(kept: ByPart<T>, kind: KindName, key: string, value: T): void {
  (kept[kind] ??= {})[key] = value;
}

/** Keeps nothing of a part's any more. */
export function forget(record: Install, kind: KindName, key: string): void {
  for (const kept of [record.parts, record.hashes, record.said, record.found]) {
    delete kept[kind]?.[key];
    if (kept[kind] && !Object.keys(kept[kind]).length) delete kept[kind];
  }
}

/** Writes a record as it is by now. */
export const save = async (ctx: Context, { _id, ...record }: Install): Promise<Install> => {
  await installsOf(ctx).replaceOne({ _id }, record as Install, { upsert: true });
  return { _id, ...record };
};
