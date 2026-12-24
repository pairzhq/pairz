/**
 * Bringing an install to what its plugin says: what an install and an
 * update both do. Parts are made one after another, in the one transaction
 * of `plugin.change`, so all of it is there or nothing, and two at once are
 * one after the other.
 *
 * Parts name one another, in circles too (an agent's instructions name the
 * one after it). So once all are there, each is held against what the
 * plugin says of it now, with every name known, and written again where
 * that differs from what it was written from: a name that wasn't known yet,
 * or another version. One someone changed meanwhile is theirs, and stays:
 * what the plugin says of it is offered, until they take it.
 */
import { type Context, failure, isPublic } from "pairz";
import type { Install } from "../contract.ts";
import { differences } from "./differ.ts";
import { KINDS } from "./kinds.ts";
import type { Its, KindName, Part, PartKind, Place } from "./kinds/kind.ts";
import { ORG } from "pairz/features/spaces/contract";
import { keyFrom } from "./ids.ts";
import { filled, type Names, NONE } from "./names.ts";
import type { Plugin } from "./plugin.ts";
import { forget, hashOf, installsIn, installsOf, plain, put, save } from "./record.ts";

/** What people and Actions call a part: `agents/checker`. */
export const nameOf = (kind: KindName, key: string): string => `${kind}/${key}`;

type Where = Pick<Install, "scope" | "under">;

/**
 * The parts of a plugin an install has, in the order they're made: in a
 * space, all; for the whole org, those kept once; and in a space that uses
 * one of the whole org's, the others.
 */
export const partsOf = (
  plugin: Plugin,
  { scope, under }: Where,
): { kind: PartKind; part: Part }[] =>
  KINDS.filter((kind) => scope === "org" ? kind.org : !under || !kind.org)
    .flatMap((kind) => kind.parts(plugin).map((part) => ({ kind, part })));

/** The whole org's install a space's hangs from, which everyone there may know. */
export const above = async (ctx: Context, { under }: Where): Promise<Install | null> =>
  under ? await installsOf(ctx.as()).findOne({ _id: under }) as Install | null : null;

/** A plugin's parts where an install is: its own, and those the whole org keeps for it. */
export const partsThere = async (
  ctx: Context,
  record: Where & Pick<Install, "parts">,
): Promise<Install["parts"]> => ({ ...record.parts, ...(await above(ctx, record))?.parts });

/**
 * The names of what's made so far, as the plugin's text calls it. What the
 * whole org keeps is read in every space, and each has a board of its own: so
 * there a board, or a routine, goes by its name, which agents find it by.
 */
export async function namesOf(
  ctx: Context,
  plugin: Plugin,
  record: Where & Pick<Install, "parts">,
): Promise<Names> {
  // Braces in one from outside are its own.
  if (plugin.outside) return NONE;
  const parts = await partsThere(ctx, record);
  const called = async (kind: KindName) => {
    const how = KINDS.find((k) => k.kind === kind)?.called;
    return Object.fromEntries(
      await Promise.all(
        Object.entries(parts[kind] ?? {})
          .map(async ([key, id]) => [key, how ? await how(ctx, id) : id] as const),
      ),
    );
  };
  const own = (plugin.manifest.agents ?? []).map((key) => parts.agents?.[key]);
  const org = record.scope === "org";
  const { boards = [], routines = [] } = plugin.manifest;
  return {
    board: org
      ? Object.fromEntries(boards.map(({ key, name }) => [key, name]))
      : await called("boards"),
    skill: await called("skills"),
    routine: org
      ? Object.fromEntries(routines.map(({ key, name }) => [key ?? keyFrom(name), name]))
      : await called("routines"),
    agent: { ...await called("uses"), ...await called("agents") },
    ...(own.every((id) => id !== undefined) ? { agents: own as string[] } : {}),
  };
}

/** Where a record's parts go, and what they're called by now. */
export const placeOf = async (
  ctx: Context,
  plugin: Plugin,
  record: Install,
  running = false,
): Promise<Place> => ({
  space: record.space,
  install: record._id,
  at: record.at,
  plugin,
  names: await namesOf(ctx, plugin, record),
  running,
  shared: !!record.under,
  apps: (plugin.manifest.integrations ?? [])
    .flatMap(({ name }) => record.parts.integrations?.[name] ?? []),
});

/**
 * What a part is written from, its names filled in: a hash of it, or, for
 * one that later versions add to, what the plugin says of it, whole.
 */
export const sayingOf = async (kind: PartKind, part: Part, place: Place): Promise<unknown> =>
  kind.lasting ? part.said : await hashOf(filled(kind.source?.(part) ?? part.said, place.names));

/** How a part stands against what its plugin says of it now. */
export type Standing = {
  is: "missing" | "same" | "behind" | "changed" | "gone";
  now?: Its;
  would: Its;
  saying: unknown;
};

/**
 * Holds a part against its plugin: not there yet (`missing`); as it says
 * (`same`); written from something else (`behind`); or that, and `changed` by
 * someone since, or `gone`. One that was there before the plugin isn't its
 * to write.
 */
export async function standingOf(
  ctx: Context,
  { kind, part }: { kind: PartKind; part: Part },
  record: Install,
  place: Place,
): Promise<Standing> {
  const saying = await sayingOf(kind, part, place);
  const id = record.parts[kind.kind]?.[part.key];
  const as = (is: Standing["is"], now?: Its): Standing => ({
    is,
    ...(now ? { now } : {}),
    would: kind.would(part, place, now),
    saying,
  });
  if (id === undefined) return as("missing");
  if (
    record.found[kind.kind]?.[part.key] ||
    plain(record.said[kind.kind]?.[part.key]) === plain(saying)
  ) return as("same");
  const now = await kind.read(ctx, id, record.space);
  if (now === undefined) return as("gone");
  if (await hashOf(now) === record.hashes[kind.kind]?.[part.key]) return as("behind", now);
  // One they made just as the plugin says it now isn't theirs to keep apart.
  const standing = as("changed", now);
  return differences(now, standing.would).length ? standing : { ...standing, is: "behind" };
}

/**
 * Brings a record's parts to what the plugin says, each kept on it as it's made. `take`: parts to
 * write as the plugin says them though someone changed them (`agents/checker`).
 */
export async function settle(
  ctx: Context,
  plugin: Plugin,
  record: Install,
  { running, take = [] }: { running?: boolean; take?: readonly string[] } = {},
): Promise<void> {
  const place = () => placeOf(ctx, plugin, record, running);
  const all = partsOf(plugin, record);
  for (const { kind, part } of all) {
    const { kind: name } = kind;
    const id = record.parts[name]?.[part.key];
    if (id !== undefined) {
      if (!take.includes(nameOf(name, part.key))) continue;
      if (await kind.read(ctx, id, record.space) !== undefined) continue;
      // One they took away, and want again.
      forget(record, name, part.key);
    }
    const here = await place();
    const made = await kind.create(ctx, part, here)
      .catch((error) => Promise.reject(at(part.title, error)));
    put(record.parts, name, part.key, made.id);
    if (made.found) put(record.found, name, part.key, made.found);
    put(record.hashes, name, part.key, await hashOf(await kind.read(ctx, made.id, record.space)));
    put(record.said, name, part.key, await sayingOf(kind, part, here));
  }
  const last = await place();
  for (const { kind, part } of all) {
    const { is, saying } = await standingOf(ctx, { kind, part }, record, last);
    if (is === "same" || is === "missing") continue;
    const theirs = is !== "behind" && !take.includes(nameOf(kind.kind, part.key));
    if (theirs && !kind.lasting) continue;
    const id = record.parts[kind.kind]![part.key];
    if (is !== "gone") {
      if (!theirs) await kind.update?.(ctx, id, part, last);
      await kind.lasting?.add(ctx, id, part, record.said[kind.kind]?.[part.key]);
    }
    put(record.said, kind.kind, part.key, saying);
    if (theirs) continue;
    put(record.hashes, kind.kind, part.key, await hashOf(await kind.read(ctx, id, record.space)));
  }
  // What this version hasn't goes, but what someone changed, which is theirs now.
  for (const [kind, key] of recorded(record)) {
    if (kind.lasting || all.some((one) => one.kind === kind && one.part.key === key)) continue;
    if (!await changedSince(ctx, kind, key, record)) await takeAway(ctx, kind, key, record);
    forget(record, kind.kind, key);
  }
}

/** Why a part can't be made, said with which. */
const at = (title: string, error: unknown) => {
  const { code, message } = error as { code?: string; message: string };
  const said = isPublic(error) || ["invalid", "forbidden", "not_found"].includes(code!);
  return said ? failure(code!, `“${title}”: ${message}`, { public: true }) : error;
};

/** Every part a record keeps, last made first. */
export const recorded = (record: Install): [PartKind, string][] =>
  [...KINDS].reverse().flatMap((kind) =>
    Object.keys(record.parts[kind.kind] ?? {}).map((key): [PartKind, string] => [kind, key])
  );

/** Whether a part isn't as the plugin wrote it: someone changed it, or it isn't there. */
export async function changedSince(
  ctx: Context,
  kind: PartKind,
  key: string,
  record: Install,
): Promise<boolean> {
  const now = await kind.read(ctx, record.parts[kind.kind]![key], record.space);
  return now === undefined || await hashOf(now) !== record.hashes[kind.kind]?.[key];
}

/**
 * Takes a part away, if it's the plugin's to take: not one that was there
 * before it, nor one another plugin of the same place found there and uses,
 * which from now on is that one's, to go when it does; nor the org's, while
 * a space's plugin uses it.
 */
export async function takeAway(ctx: Context, kind: PartKind, key: string, record: Install) {
  const { kind: name } = kind;
  const { space } = record;
  const found = record.found[name]?.[key];
  if (found === true || kind.lasting || !kind.remove) return;
  const id = record.parts[name]![key];
  const others = await installsIn(ctx, {
    ...(space === ORG ? {} : { space }),
    _id: { $ne: record._id },
  });
  for (const other of others) {
    const [theirs] = Object.entries(other.parts[name] ?? {}).find(([, one]) => one === id) ?? [];
    if (theirs === undefined) continue;
    if (other.space === space) {
      if (found) put(other.found, name, theirs, found);
      else delete other.found[name]?.[theirs];
      await save(ctx, other);
      return;
    }
    // The org's, which a space's plugin uses: an agent leaves the others (kinds/uses.ts).
    if (name !== "uses") return;
  }
  if (await kind.read(ctx, id, space) !== undefined) await kind.remove(ctx, id, space, found);
}
