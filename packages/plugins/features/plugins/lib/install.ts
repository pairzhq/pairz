/**
 * Installing a plugin: its parts made one after another, each part's id kept
 * on the install record as soon as it's there. So an install that stops (a
 * refusal, a crash, a closed page) goes on where it was when it's run again,
 * and no part is made twice: before making one, the record says it's about
 * to be, and a later run looks for what that attempt made; and of two runs
 * at once, the second to finish a part takes its own away.
 *
 * Parts name one another, in circles too (an agent's instructions name the
 * one after it), so those made before what they name are written once more
 * at the end, with every name known. Then a hash of each part, as it was
 * installed, says later whether someone changed it since.
 */
import { type Context, failure, isPublic } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import { appOf } from "./app.ts";
import { unapproved } from "./approved.ts";
import { check, problemsSaid } from "./check.ts";
import { KINDS } from "./kinds.ts";
import type { KindName, Part, PartKind, Place } from "./kinds/kind.ts";
import { filled, type Names, whole } from "./names.ts";
import { answersIn, byOf, everywhere, teamFrom } from "./org.ts";
import type { Plugin, Problem } from "./plugin.ts";

/** A plugin's install record in a space, or the org: one, so its prices keep their ids when it's installed again. */
export const installId = (plugin: string, space: string): string =>
  `${plugin}@${space === ORG ? "org" : space}`;

/** JSON with its keys in one order, so equal values read the same. */
const plain = (value: unknown): string =>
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

/**
 * What's wrong with a plugin here: with its files, for this app, for the whole org, with prices
 * nobody approved, and with the models it names.
 */
export async function problemsOf(
  ctx: Pick<Context, "describe" | "call" | "resources">,
  plugin: Plugin,
  space: string,
) {
  const problems = [...check(plugin, appOf(ctx.describe())), ...await unapproved(ctx, plugin)];
  if (space === ORG) {
    problems.push(
      ...KINDS.filter((kind) => !kind.org && kind.parts(plugin).length).map(({ kind }) => ({
        at: `plugin.json: ${kind}`,
        message: `${kind} are installed in one space, not for the whole org, yet`,
      })),
    );
  }
  for (const [name, { model }] of Object.entries(plugin.agents)) {
    if (!model) continue;
    await ctx.call("models.check", { model, port: "llm" }).catch((error: Error) => {
      problems.push({ at: `agents/${name}.md`, message: error.message });
    });
  }
  return problems;
}

/** The names of what's made so far, as its text calls it. */
async function namesOf(ctx: Context, plugin: Plugin, parts: Install["parts"]): Promise<Names> {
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
    board: await called("boards"),
    skill: await called("skills"),
    routine: await called("routines"),
    agent: { ...await called("uses"), ...await called("agents") },
    ...(own.every((id) => id !== undefined) ? { agents: own as string[] } : {}),
  };
}

/** A failure on the way, said with the part it was at, and that it can go on from there. */
function stopped(title: string, part: Part | undefined, error: unknown) {
  const { code, message } = error as { code?: string; message: string };
  // A refusal's words are for people; a fault's, its insides, aren't.
  const why = isPublic(error) || ["invalid", "forbidden", "not_found"].includes(code!)
    ? message.replace(/\.?\s*$/, ".")
    : "Something went wrong.";
  return failure(
    code ?? "stopped",
    `“${title}” stopped${part ? ` at “${part.title}”` : ""}: ${why} ` +
      "Install it again to go on from there.",
    { public: true },
  );
}

const refusal = (title: string, problems: Problem[]) =>
  failure("invalid", `“${title}” can't be installed:\n${problemsSaid(problems)}`, {
    public: true,
  });

/** `kept` with one more part's: by its kind, then its key. */
const withPart = <T>(kept: ByPart<T> = {}, kind: KindName, key: string, value: T): ByPart<T> => ({
  ...kept,
  [kind]: { ...kept[kind], [key]: value },
});

/** `kept` without one part's. */
const without = <T>(kept: ByPart<T> = {}, kind: KindName, key: string): ByPart<T> =>
  Object.fromEntries(
    Object.entries({ ...kept, [kind]: { ...kept[kind], [key]: undefined } })
      .map(([k, parts]) => [k, Object.entries(parts).filter(([, value]) => value !== undefined)])
      .filter(([, parts]) => parts.length)
      .map(([k, parts]) => [k, Object.fromEntries(parts as [string, T][])]),
  );

/**
 * Changes a record from what it says now: `change` is asked again when
 * another run changed it meanwhile (`rev`), so neither writes over the other.
 */
export async function save(
  ctx: Context,
  _id: string,
  change: (now: Install) => Partial<Install> | undefined,
): Promise<Install> {
  const installs = ctx.db.collection<Install>("pluginInstall");
  for (;;) {
    const now = await installs.findOne({ _id }) as Install | null;
    if (!now) throw failure("not_found", "This install is gone.", { public: true });
    const changed = change(now);
    if (!changed) return now;
    const next = { ...changed, rev: now.rev + 1 };
    const { matchedCount } = await installs.updateOne({ _id, rev: now.rev }, { $set: next });
    if (matchedCount) return { ...now, ...next };
  }
}

/**
 * Installs `plugin` in `space` (or `*`, the whole org), as the caller, or
 * goes on with an install that stopped. `answers`: the agent it says to talk
 * to first answers the space's new chats.
 */
export async function install(
  ctx: Context,
  plugin: Plugin,
  space: string,
  { running = false, answers = false }: { running?: boolean; answers?: boolean } = {},
): Promise<Install> {
  const { name, title = name, version } = plugin.manifest;
  const installs = ctx.db.collection<Install>("pluginInstall");
  const _id = installId(name, space);
  const digest = await hashOf(plugin.files);
  const before = await installs.findOne({ _id }) as Install | null;
  if (before?.state === "installed") {
    if (before.digest === digest) return before;
    throw failure("invalid", `“${title}” ${before.version} is installed here already.`, {
      public: true,
    });
  }
  if (!before && space !== ORG && await everywhere(ctx, name)) {
    throw failure("invalid", `“${title}” is installed for the whole org already.`, {
      public: true,
    });
  }
  const problems = await problemsOf(ctx, plugin, space);
  if (problems.length) throw refusal(title ?? "This plugin", problems);

  const by = byOf(ctx);
  if (!before) {
    const fresh: Install = {
      _id,
      plugin: name,
      title,
      version,
      digest,
      scope: space === ORG ? "org" : "space",
      space,
      by,
      state: "installing",
      parts: {},
      hashes: {},
      tried: {},
      // Said before its agents join the spaces there are: one made meanwhile starts with them.
      ...(space === ORG ? { team: teamFrom(plugin) } : {}),
      rev: 0,
      at: new Date().toISOString(),
    };
    await installs.insertOne(fresh).catch((error) => {
      // Someone started it a moment before: this goes on with theirs.
      if ((error as { code?: string }).code !== "duplicate_key") throw error;
    });
  }
  // A plugin that changed while its install was stopped: what's there is written again, as it is now.
  let record = await save(
    ctx,
    _id,
    (now) => now.digest === digest ? undefined : { version, title, digest, hashes: {} },
  );

  const place = async (): Promise<Place> => ({
    space,
    install: _id,
    at: record.at,
    plugin,
    names: await namesOf(ctx, plugin, record.parts),
    running,
  });
  const all = KINDS.flatMap((kind) => kind.parts(plugin).map((part) => ({ kind, part })));
  let at: Part | undefined;
  try {
    for (const { kind, part } of all) {
      if (record.parts[kind.kind]?.[part.key] !== undefined) continue;
      at = part;
      record = await make(ctx, kind, part, await place(), by);
    }
    const last = await place();
    for (const { kind, part } of all) {
      if (record.hashes[kind.kind]?.[part.key] !== undefined) continue;
      at = part;
      const id = record.parts[kind.kind]![part.key];
      if (await kind.read(ctx, id) !== undefined) await kind.update?.(ctx, id, part, last);
      const hash = await hashOf(await kind.read(ctx, id));
      record = await save(ctx, _id, (now) => ({
        hashes: withPart(now.hashes, kind.kind, part.key, hash),
      }));
    }
    at = undefined;
    // For the whole org, it takes no space from whoever its people chose.
    await answersIn(ctx, plugin, record, answers && space !== ORG);
  } catch (error) {
    const said = stopped(title, at, error);
    await save(ctx, _id, () => ({ problem: said.message })).catch(() => {});
    throw said;
  }
  return await save(
    ctx,
    _id,
    (now) =>
      now.state === "installed"
        ? undefined
        : { state: "installed", installed: new Date().toISOString(), problem: "" },
  );
}

/** Makes one part and keeps its id; one another run made meanwhile stays, and this one goes. */
async function make(
  ctx: Context,
  kind: PartKind,
  part: Part,
  place: Place,
  by: string,
): Promise<Install> {
  const { kind: name } = kind;
  const { key } = part;
  const mine = { by, at: new Date().toISOString() };
  const begun = await save(
    ctx,
    place.install,
    (now) =>
      now.parts[name]?.[key] !== undefined || now.tried[name]?.[key]
        ? undefined
        : { tried: withPart(now.tried, name, key, mine), problem: "" },
  );
  if (begun.parts[name]?.[key] !== undefined) return begun;
  // Another run was at it, stopped or still going: it may have made it.
  const theirs = begun.tried[name]![key];
  const tried = theirs.at === mine.at && theirs.by === by ? undefined : theirs;
  let made;
  try {
    made = await kind.create(ctx, part, place, tried);
  } catch (error) {
    // Its name was taken as it was being made: by the same part, in another run, or by something
    // else, and the next name is free.
    if (!["duplicate_key", "invalid"].includes((error as { code?: string }).code!)) throw error;
    const now = await save(ctx, place.install, () => undefined);
    if (now.parts[name]?.[key] !== undefined) return now;
    made = await kind.create(ctx, part, place, theirs).catch(() => Promise.reject(error));
  }
  // With every name it holds known, it's as it will be: its hash is this one.
  const hash = whole(kind.holds?.(part, place.plugin), place.names)
    ? await hashOf(await kind.read(ctx, made.id))
    : undefined;
  const { id, found } = made;
  const after = await save(
    ctx,
    place.install,
    (now) =>
      now.parts[name]?.[key] !== undefined ? undefined : {
        parts: withPart(now.parts, name, key, id),
        ...(hash === undefined ? {} : { hashes: withPart(now.hashes, name, key, hash) }),
        ...(found ? { found: withPart(now.found, name, key, true) } : {}),
        tried: without(now.tried, name, key),
      },
  );
  if (after.parts[name]![key] !== id && !found) await kind.remove?.(ctx, id);
  return after;
}

/** The plugin's first words for whoever installed it, with its parts' names in them. */
export const startOf = async (ctx: Context, plugin: Plugin, record?: Install | null) =>
  plugin.manifest.start &&
  filled(plugin.manifest.start, await namesOf(ctx, plugin, record?.parts ?? {}));
