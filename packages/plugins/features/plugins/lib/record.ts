/**
 * An install's record: its id, what tells one version of a part from
 * another, and the one way it's changed: from what it says now, so of two
 * runs at once neither writes over the other.
 */
import { type Context, failure, type Filter, type FindOptions } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import type { KindName } from "./kinds/kind.ts";
import type { Plugin } from "./plugin.ts";

/** A plugin's install record in a space, or the org: one, so its prices keep their ids when it's installed again. */
export const installId = (plugin: string, space: string): string =>
  `${plugin}@${space === ORG ? "org" : space}`;

export const installsOf = (ctx: Pick<Context, "db">) => ctx.db.collection<Install>("pluginInstall");

/** The installs there are, whole or on their way: not what one that was removed left. */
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

/** `kept` with one more part's: by its kind, then its key. */
export const withPart = <T>(
  kept: ByPart<T> = {},
  kind: KindName,
  key: string,
  value: T,
): ByPart<T> => ({ ...kept, [kind]: { ...kept[kind], [key]: value } });

/** `kept` without one part's. */
export const without = <T>(kept: ByPart<T> = {}, kind: KindName, key: string): ByPart<T> =>
  Object.fromEntries(
    Object.entries({ ...kept, [kind]: { ...kept[kind], [key]: undefined } })
      .map(([k, parts]) => [k, Object.entries(parts).filter(([, value]) => value !== undefined)])
      .filter(([, parts]) => parts.length)
      .map(([k, parts]) => [k, Object.fromEntries(parts as [string, T][])]),
  );

/** A record with nothing left of one part. */
export const forgotten = (now: Install, kind: KindName, key: string): Partial<Install> => ({
  parts: without(now.parts, kind, key),
  hashes: without(now.hashes, kind, key),
  said: without(now.said, kind, key),
  found: without(now.found, kind, key),
  tried: without(now.tried, kind, key),
});

/** Where each kind of work on a record ends: a run that finds it there was beaten to it. */
const ENDS = { installing: "installed", updating: "installed", removing: "removed" } as const;

/** The states of a record under work. */
export type Working = keyof typeof ENDS;

/** Whether a record is still under this work, or another run of it finished. */
export const under = (now: Install, state: Working): boolean =>
  now.state === state || now.state === ENDS[state];

/**
 * Changes a record from what it says now: `change` is asked again when
 * another run changed it meanwhile (`rev`). Given the `state` it's in for
 * the work at hand, it stops that work once it's in another: an install
 * someone removes meanwhile makes nothing more.
 */
export async function save(
  ctx: Context,
  _id: string,
  change: (now: Install) => Partial<Install> | undefined,
  state?: Working,
): Promise<Install> {
  const installs = installsOf(ctx);
  for (;;) {
    const now = await installs.findOne({ _id }) as Install | null;
    if (!now) throw failure("not_found", "This install is gone.", { public: true });
    if (state && !under(now, state)) {
      throw failure("invalid", "Someone is changing it meanwhile.", { public: true });
    }
    const changed = change(now);
    if (!changed) return now;
    const next = { ...changed, rev: now.rev + 1 };
    const { matchedCount } = await installs.updateOne({ _id, rev: now.rev }, { $set: next });
    if (matchedCount) return { ...now, ...next };
  }
}
