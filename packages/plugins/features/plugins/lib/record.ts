/**
 * An install's record: its id, what tells one version of a part from
 * another, and what it keeps of each part.
 */
import type { Context, Filter, FindOptions } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import type { KindName } from "./kinds/kind.ts";
import type { Plugin } from "./plugin.ts";

/** A plugin's install record in a space, or the org: one, so its prices keep their ids when it's installed again. */
export const installId = (plugin: string, space: string): string =>
  `${plugin}@${space === ORG ? "org" : space}`;

export const installsOf = (ctx: Pick<Context, "db">) => ctx.db.collection<Install>("pluginInstall");

/** The installs there are: not what one that was removed left. */
export const installsIn = async (
  ctx: Pick<Context, "db">,
  where: Filter,
  options?: FindOptions,
): Promise<Install[]> =>
  await installsOf(ctx).find({ ...where, state: { $ne: "removed" } }, options);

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
