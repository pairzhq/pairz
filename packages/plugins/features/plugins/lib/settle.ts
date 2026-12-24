/**
 * Bringing an install to what its plugin says: what an install and an
 * update both do. Parts are made one after another, each one's id kept on
 * the record as soon as it's there. So work that stops (a refusal, a crash,
 * a closed page) goes on where it was when it's run again, and no part is
 * made twice: before making one, the record says it's about to be, and a
 * later run looks for what that attempt made; and of two runs at once, the
 * second to finish a part takes its own away.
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
import {
  forgotten,
  hashOf,
  installsOf,
  plain,
  save,
  under,
  without,
  withPart,
  type Working,
} from "./record.ts";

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
  there: [],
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
  // Written already by a run that stopped before it said so, or it wouldn't read just so.
  const standing = as("changed", now);
  return differences(now, standing.would).length ? standing : { ...standing, is: "behind" };
}

/** What work on a record does, and is called. */
export type Work = {
  state: Working;
  by: string;
  /** Whether routines it makes start running at once. */
  running?: boolean;
  /** Parts to write as the plugin says them though someone changed them (`agents/checker`). */
  take?: readonly string[];
  /** What's left to do once its parts are there, before it's done. */
  last?(record: Install): Promise<void>;
};

const AGAIN = { installing: "Install", updating: "Update", removing: "Remove" } as const;

/** What's said already, with where it stopped: by the work on a space, inside the whole org's. */
const told = new WeakSet<object>();

/** A failure on the way, said with the part it was at, and that it can go on from there. */
function stopped(title: string, at: string, state: Working, error: unknown) {
  const { code, message } = error as { code?: string; message: string };
  // A refusal's words are for people; a fault's, its insides, aren't.
  const why = isPublic(error) || ["invalid", "forbidden", "not_found"].includes(code!)
    ? message.replace(/\.?\s*$/, ".")
    : "Something went wrong.";
  return failure(
    code ?? "stopped",
    `“${title}” stopped at “${at}”: ${why} ${AGAIN[state]} it again to go on from there.`,
    { public: true },
  );
}

/** Runs work on a record part by part: where it stops is said, and kept on the record. */
export async function working<T>(
  ctx: Context,
  { _id, title }: Pick<Install, "_id" | "title">,
  state: Working,
  run: (at: (title: string) => void) => Promise<T>,
): Promise<T> {
  let part = title;
  try {
    return await run((title) => part = title);
  } catch (error) {
    const said = told.has(error as object) ? error as Error : stopped(title, part, state, error);
    told.add(said);
    await save(ctx, _id, (now) => now.state === state ? { problem: said.message } : undefined)
      .catch(() => {});
    throw said;
  }
}

/** Brings a record's parts to what the plugin says, and answers it as it is then. */
export async function settle(
  ctx: Context,
  plugin: Plugin,
  from: Install,
  { state, by, running, take = [], last: finish }: Work,
): Promise<Install> {
  let record = from;
  const { _id } = record;
  const place = () => placeOf(ctx, plugin, record, running);
  const all = partsOf(plugin, record);
  return await working(ctx, record, state, async (at) => {
    for (const { kind, part } of all) {
      const id = record.parts[kind.kind]?.[part.key];
      if (id !== undefined) {
        if (!take.includes(nameOf(kind.kind, part.key))) continue;
        if (await kind.read(ctx, id, record.space) !== undefined) continue;
        // One they took away, and want again.
        record = await save(ctx, _id, (now) => forgotten(now, kind.kind, part.key), state);
      }
      at(part.title);
      record = await make(ctx, kind, part, await place(), { state, by });
    }
    const last = await place();
    for (const { kind, part } of all) {
      const { is, saying } = await standingOf(ctx, { kind, part }, record, last);
      if (is === "same" || is === "missing") continue;
      const theirs = is !== "behind" && !take.includes(nameOf(kind.kind, part.key));
      if (theirs && !kind.lasting) continue;
      at(part.title);
      const id = record.parts[kind.kind]![part.key];
      if (is !== "gone") {
        if (!theirs) await kind.update?.(ctx, id, part, last);
        await kind.lasting?.add(ctx, id, part, record.said[kind.kind]?.[part.key]);
      }
      const hash = theirs ? undefined : await hashOf(await kind.read(ctx, id, record.space));
      record = await save(ctx, _id, (now) => ({
        said: withPart(now.said, kind.kind, part.key, saying),
        ...(hash ? { hashes: withPart(now.hashes, kind.kind, part.key, hash) } : {}),
      }), state);
    }
    // What this version hasn't goes, but what someone changed, which is theirs now.
    for (const [kind, key] of recorded(record)) {
      if (kind.lasting || all.some((one) => one.kind === kind && one.part.key === key)) continue;
      // Another run took it meanwhile.
      if (record.parts[kind.kind]?.[key] === undefined) continue;
      at(nameOf(kind.kind, key));
      if (!await changedSince(ctx, kind, key, record)) await takeAway(ctx, kind, key, record);
      record = await save(ctx, _id, (now) => forgotten(now, kind.kind, key), state);
    }
    await finish?.(record);
    return await save(ctx, _id, (now) =>
      now.state === "installed" ? undefined : {
        state: "installed",
        [state === "updating" ? "updated" : "installed"]: new Date().toISOString(),
        problem: "",
      }, state);
  });
}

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
  const others = await installsOf(ctx).find({
    ...(space === ORG ? {} : { space }),
    _id: { $ne: record._id },
  }) as Install[];
  for (const other of others.filter((one) => one.state !== "removed")) {
    const [theirs] = Object.entries(other.parts[name] ?? {}).find(([, one]) => one === id) ?? [];
    if (theirs === undefined) continue;
    if (other.space === space) {
      await save(ctx, other._id, (now) => ({
        found: found ? withPart(now.found, name, theirs, found) : without(now.found, name, theirs),
      }));
      return;
    }
    // The org's, which a space's plugin uses: an agent leaves the others (kinds/uses.ts).
    if (name !== "uses") return;
  }
  await removed(ctx, kind, id, space, found);
}

/** Takes a part away, unless it's gone, or someone else takes it at the same moment. */
async function removed(
  ctx: Context,
  kind: PartKind,
  id: string,
  space: string,
  found?: true | string[],
): Promise<void> {
  if (await kind.read(ctx, id, space) === undefined) return;
  await kind.remove?.(ctx, id, space, found).catch(async (error) => {
    if (await kind.read(ctx, id, space) !== undefined) throw error;
  });
}

/** How long a run waits for another that's making the same part: longer than making one takes. */
const A_MOMENT = 2_000;

/** Makes one part and keeps its id; one another run made meanwhile stays, and this one goes. */
async function make(
  ctx: Context,
  kind: PartKind,
  part: Part,
  place: Place,
  { state, by }: Pick<Work, "state" | "by">,
): Promise<Install> {
  const { kind: name } = kind;
  const { key } = part;
  const mine = {
    by,
    at: new Date().toISOString(),
    as: kind.as?.(part) ?? part.title.trim(),
    there: await kind.there?.(ctx, part, place) ?? [],
  };
  let begun = await save(
    ctx,
    place.install,
    (now) =>
      now.parts[name]?.[key] !== undefined || now.tried[name]?.[key]
        ? undefined
        : { tried: withPart(now.tried, name, key, mine), problem: "" },
    state,
  );
  if (begun.parts[name]?.[key] !== undefined) return begun;
  const theirs = begun.tried[name]![key];
  const tried = theirs.at === mine.at && theirs.by === by ? undefined : theirs;
  // Another run is at it this moment: what it makes is what's kept, under the name it asked for.
  while (tried && !begun.problem && Date.now() - Date.parse(tried.at) < A_MOMENT) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    begun = await save(ctx, place.install, () => undefined, state);
    if (begun.parts[name]?.[key] !== undefined) return begun;
    if (begun.tried[name]?.[key]?.at !== tried.at) break;
  }
  // It stopped, or is still going: it may have made it.
  place = { ...place, there: theirs.there };
  let made;
  try {
    made = await kind.create(ctx, part, place, tried);
  } catch (error) {
    // Its name was taken as it was being made: by the same part, in another run, or by something
    // else, and the next name is free.
    if (!["duplicate_key", "invalid"].includes((error as { code?: string }).code!)) throw error;
    const now = await save(ctx, place.install, () => undefined, state);
    if (now.parts[name]?.[key] !== undefined) return now;
    made = await kind.create(ctx, part, place, theirs).catch(() => Promise.reject(error));
  }
  const { id, found } = made;
  // Two other runs may have come upon the same one, and both see it isn't the one that stays.
  const gone = async () => {
    if (!found) await removed(ctx, kind, id, place.space);
  };
  const hash = await hashOf(await kind.read(ctx, id, place.space));
  const saying = await sayingOf(kind, part, place);
  const after = await save(
    ctx,
    place.install,
    (now) =>
      now.parts[name]?.[key] !== undefined ? undefined : {
        parts: withPart(now.parts, name, key, id),
        hashes: withPart(now.hashes, name, key, hash),
        said: withPart(now.said, name, key, saying),
        ...(found ? { found: withPart(now.found, name, key, found) } : {}),
        tried: without(now.tried, name, key),
      },
    state,
  ).catch(async (error) => {
    // Being taken away meanwhile: this one with the rest. Else it stays, said to be on its way:
    // another run may have come upon it and kept it, and the next one does.
    const now = await installsOf(ctx).findOne({ _id: place.install }) as Install | null;
    if (!now || !under(now, state)) await gone().catch(() => {});
    throw error;
  });
  if (after.parts[name]![key] !== id) await gone();
  return after;
}
