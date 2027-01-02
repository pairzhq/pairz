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
import { ALL, either, placeOf as placeIn, type Seen } from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import { differences } from "./differ.ts";
import { KINDS } from "./kinds.ts";
import type { Its, KindName, Part, PartKind, Place } from "./kinds/kind.ts";
import { keyFrom } from "./ids.ts";
import { filled, type Names, NONE } from "./names.ts";
import type { Plugin } from "./plugin.ts";
import { follow } from "./seen.ts";
import { forget, hashOf, installsIn, plain, put, save } from "./record.ts";

/** What people and Actions call a part: `agents/checker`. */
export const nameOf = (kind: KindName, key: string): string => `${kind}/${key}`;

/** The parts of a plugin, in the order they're made. */
export const partsOf = (plugin: Plugin): { kind: PartKind; part: Part }[] =>
  KINDS.flatMap((kind) => kind.parts(plugin).map((part) => ({ kind, part })));

/** Whether a part of the plugin isn't there yet, whatever became of it since. */
export const missing = (plugin: Plugin, record: Install): boolean =>
  partsOf(plugin).some(({ kind, part }) => record.parts[kind.kind]?.[part.key] === undefined);

/** The names of what's made so far, as the plugin's text calls it. */
export async function namesOf(
  ctx: Context,
  plugin: Plugin,
  { parts }: Pick<Install, "parts">,
): Promise<Names> {
  // Braces in one from outside are its own.
  if (plugin.outside) return NONE;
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
  return {
    workflow: await called("workflows"),
    skill: await called("skills"),
    routine: await called("routines"),
    agent: { ...await called("uses"), ...await called("agents") },
    ...(own.every((id) => id !== undefined) ? { agents: own as string[] } : {}),
  };
}

/**
 * The same, as what its agents and skills say them. For all spaces, a
 * workflow, or a routine, goes by its name, which agents find it by: a space
 * that's left out may have one of its own by that name, and the same agents.
 */
export function calledIn({ manifest, outside }: Plugin, names: Names, list: Seen): Names {
  if (outside || !list.includes(ALL)) return names;
  const { workflows = [], routines = [] } = manifest;
  return {
    ...names,
    workflow: Object.fromEntries(workflows.map(({ key, name }) => [key, name])),
    routine: Object.fromEntries(routines.map(({ key, name }) => [key ?? keyFrom(name), name])),
  };
}

/** Where a record's parts go, and what they're called by now. */
export async function placeOf(
  ctx: Context,
  plugin: Plugin,
  record: Install,
  running = false,
): Promise<Place> {
  const names = await namesOf(ctx, plugin, record);
  return {
    in: placeIn("pluginInstall", record),
    list: record.in,
    install: record._id,
    at: record.at,
    plugin,
    names,
    called: calledIn(plugin, names, record.in),
    running,
    apps: (plugin.manifest.integrations ?? [])
      .flatMap(({ name }) => record.parts.integrations?.[name] ?? []),
  };
}

/**
 * What a part is written from, its names filled in: a hash of it, or, for
 * one that later versions add to, what the plugin says of it, whole.
 */
export const sayingOf = async (kind: PartKind, part: Part, place: Place): Promise<unknown> =>
  kind.lasting
    ? part.said
    : await hashOf(
      filled(kind.source?.(part) ?? part.said, kind.authored ? place.called : place.names),
    );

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
  const now = await kind.read(ctx, id, record.in);
  if (now === undefined) return as("gone");
  if (await hashOf(now) === record.hashes[kind.kind]?.[part.key]) return as("behind", now);
  // One they made just as the plugin says it now isn't theirs to keep apart.
  const standing = as("changed", now);
  return differences(now, standing.would).length ? standing : { ...standing, is: "behind" };
}

/**
 * Brings a record's parts to what the plugin says, each kept on it as it's made. `take`: parts to
 * write as the plugin says them though someone changed them (`agents/checker`); `without`: kinds
 * that aren't made yet, which an update brings.
 */
export async function settle(
  ctx: Context,
  plugin: Plugin,
  record: Install,
  { running, take = [], without = [] }: {
    running?: boolean;
    take?: readonly string[];
    without?: readonly KindName[];
  } = {},
): Promise<void> {
  const place = () => placeOf(ctx, plugin, record, running);
  const all = partsOf(plugin);
  for (const { kind, part } of all) {
    const { kind: name } = kind;
    const id = record.parts[name]?.[part.key];
    if (id === undefined && without.includes(name)) continue;
    if (id !== undefined) {
      if (!take.includes(nameOf(name, part.key))) continue;
      if (await kind.read(ctx, id, record.in) !== undefined) continue;
      // One they took away, and want again.
      forget(record, name, part.key);
    }
    const here = await place();
    const made = await kind.create(ctx, part, here)
      .catch((error) => Promise.reject(at(part.title, error)));
    put(record.parts, name, part.key, made.id);
    if (made.found) put(record.found, name, part.key, made.found);
    put(record.hashes, name, part.key, await hashOf(await kind.read(ctx, made.id, record.in)));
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
    put(record.hashes, kind.kind, part.key, await hashOf(await kind.read(ctx, id, record.in)));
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
  const now = await kind.read(ctx, record.parts[kind.kind]![key], record.in);
  return now === undefined || await hashOf(now) !== record.hashes[kind.kind]?.[key];
}

/**
 * Takes a part away, if it's the plugin's to take: not one that was there
 * before it. One that other plugins found there and use is from now on the
 * first one's, to go when it does, and only for who uses it still.
 */
export async function takeAway(ctx: Context, kind: PartKind, key: string, record: Install) {
  const { kind: name } = kind;
  const found = record.found[name]?.[key];
  if (found === true || kind.lasting || !kind.remove) return;
  const id = record.parts[name]![key];
  const users = (await installsIn(ctx.as(), { _id: { $ne: record._id } }))
    .filter((one) => Object.values(one.parts[name] ?? {}).includes(id));
  if (!users.length) {
    if (await kind.read(ctx, id, record.in) !== undefined) await kind.remove(ctx, id, found);
    return;
  }
  const [heir] = users;
  const [theirs] = Object.entries(heir.parts[name]!).find(([, one]) => one === id)!;
  if (found) put(heir.found, name, theirs, found);
  else delete heir.found[name]?.[theirs];
  await save(ctx.as(), heir);
  const now = users.map((one) => one.in).reduce(either, found ?? heir.in);
  await follow(ctx, kind, id, either(now, record.in), now);
}
