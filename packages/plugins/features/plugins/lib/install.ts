/**
 * Installing a plugin: what's wrong with it said all together, before
 * anything is made; then its parts, made as whoever installs it would by
 * hand (./settle.ts), for the spaces it's installed in: one, several or all.
 * A space has a plugin once. One that was removed finds the workflows it
 * left, with their cards, and its prices keep the names they had, so what was
 * charged for a card once isn't again.
 */
import { type Context, failure } from "pairz";
import { ALL, only, type Seen } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import { answersIn, byOf } from "./answers.ts";
import { appOf } from "./app.ts";
import { unapproved } from "./approved.ts";
import { check, problemsSaid } from "./check.ts";
import { KINDS } from "./kinds.ts";
import type { KindName } from "./kinds/kind.ts";
import { filled } from "./names.ts";
import { held } from "./outside/held.ts";
import type { Plugin } from "./plugin.ts";
import { clashing, digestOf, installId, installsIn, installsOf, save } from "./record.ts";
import { calledIn, namesOf, settle } from "./settle.ts";
import { termsOf } from "./terms.ts";

/**
 * What's wrong with a plugin here: with its files, for this app, with prices nobody approved, and
 * with the models it names.
 */
export async function problemsOf(
  ctx: Pick<Context, "describe" | "call" | "resources">,
  plugin: Plugin,
) {
  const app = appOf(ctx.describe());
  const problems = [
    ...check(plugin, app),
    ...held(plugin, app),
    ...await unapproved(ctx, plugin),
  ];
  for (const [name, { model }] of Object.entries(plugin.agents)) {
    if (!model) continue;
    await ctx.call("models.check", { model, port: "llm" }).catch((error: Error) => {
      problems.push({ at: `agents/${name}.md`, message: error.message });
    });
  }
  return problems;
}

/** Throws everything wrong with a plugin here, together. */
export async function mustWork(ctx: Context, plugin: Plugin): Promise<void> {
  const problems = await problemsOf(ctx, plugin);
  if (!problems.length) return;
  const { title = "This plugin" } = plugin.manifest;
  throw failure("invalid", `“${title}” can't be installed:\n${problemsSaid(problems)}`, {
    public: true,
  });
}

/** Of the lasting parts an earlier install left, those that can be used again, as the record keeps them. */
async function left(ctx: Context, record: Install) {
  const again: Pick<Install, "parts" | "hashes" | "said"> = { parts: {}, hashes: {}, said: {} };
  for (const { kind, lasting } of KINDS) {
    for (const [key, id] of Object.entries(record.parts[kind] ?? {})) {
      if (!await lasting?.again(ctx, id, record.in)) continue;
      for (const field of ["parts", "hashes", "said"] as const) {
        const kept: ByPart<unknown> = again[field];
        kept[kind] = { ...kept[kind], [key]: record[field][kind]![key] };
      }
    }
  }
  return again;
}

/** Throws where another install of the plugin is in one of these spaces already: each has it once. */
export async function onceEach(
  ctx: Context,
  { plugin, title }: Pick<Install, "plugin" | "title">,
  list: Seen,
  self?: string,
): Promise<void> {
  const others = await clashing(ctx, plugin, list, self);
  if (!others.length) return;
  const all = others.some((one) => one.in.includes(ALL));
  const spaces = await ctx.db.collection<{ name: string }>("space").find(
    { _id: { $in: others.flatMap(({ both }) => both) } },
    { sort: { name: 1 } },
  );
  const where = spaces.map((space) => space.name).join(", ") || "a space you can't see";
  throw failure(
    "invalid",
    all
      ? `“${title}” is installed for all spaces already: leave out there those that want their own.`
      : `“${title}” is installed in ${where} already: choose other spaces, or remove it there first.`,
    { public: true },
  );
}

/** Throws where a plugin isn't for those spaces: some are for one alone, some for the whole org. */
export function mustSuit({ manifest: { title, where }, outside }: Plugin, list: Seen): void {
  const all = list.includes(ALL);
  const why = outside && only(list) === undefined
    ? `“${title}” comes from outside, and was approved for its space alone.`
    : where.includes(all ? "org" : "space")
    ? undefined
    : all
    ? `“${title}” is for the spaces it's installed in, not for all of them.`
    : `“${title}” is for all spaces, not for some.`;
  if (why) throw failure("invalid", why, { public: true });
}

/**
 * Installs `plugin` for the spaces on `list`, as the caller. `answers`: the
 * agent it says to talk to first is their default responder.
 */
export async function install(
  ctx: Context,
  plugin: Plugin,
  list: Seen,
  how: { running?: boolean; answers?: boolean; without?: KindName[] } = {},
): Promise<Install> {
  const had = await sameAs(ctx, plugin, list);
  if (had?.digest !== await digestOf(plugin)) {
    if (!had) await mustWork(ctx, plugin);
    return await change(ctx, plugin, { work: "install", list, ...how });
  }
  return had;
}

/** The install of a plugin for just these spaces. */
const sameAs = async (ctx: Context, { manifest: { name } }: Plugin, list: Seen) =>
  (await installsIn(ctx, { plugin: name })).find((one) => one.in.join() === list.join());

/**
 * Has `plugin.change` do it, then asks the servers of its that nobody signs in to for their tools,
 * which a transaction can't wait for: one that doesn't answer says so where it's managed.
 */
export async function change(
  ctx: Context,
  { manifest: { name: plugin, integrations = [] } }: Plugin,
  how: { work: "install" | "update"; [how: string]: unknown },
): Promise<Install> {
  const record = await ctx.call<Install>("plugin.change", { plugin, ...how });
  for (const { name, mode } of integrations) {
    const server = record.parts.integrations?.[name];
    if (mode !== "none" || !server || record.found.integrations?.[name]) continue;
    await ctx.call("mcp.refresh", { server }).catch(() => {});
  }
  return record;
}

/**
 * The record of an install as it starts: what one for the same spaces left when it was removed
 * goes on, with its id, so what was charged for once isn't again.
 */
async function started(ctx: Context, plugin: Plugin, list: Seen): Promise<Install> {
  const { name, title = name, version } = plugin.manifest;
  const all = await installsOf(ctx.as()).find({ plugin: name }) as Install[];
  const before = all.find((one) => one.state === "removed" && one.in.join() === list.join());
  const first = installId(name, list);
  let _id = before?._id ?? first;
  for (let n = 2; !before && all.some((one) => one._id === _id); n++) _id = `${first}-${n}`;
  const at = new Date().toISOString();
  return {
    _id,
    in: list,
    plugin: name,
    title,
    version,
    digest: await digestOf(plugin),
    by: byOf(ctx),
    state: "installed",
    agreed: await termsOf(plugin),
    ...(before ? await left(ctx, before) : { parts: {}, hashes: {}, said: {} }),
    found: {},
    at,
    installed: at,
  };
}

/** Installing it, in `plugin.change`'s transaction. */
export async function installing(
  ctx: Context,
  plugin: Plugin,
  list: Seen,
  { running, answers, without }: {
    running?: boolean;
    answers?: boolean;
    without?: readonly KindName[];
  },
): Promise<Install> {
  const { name, title = name } = plugin.manifest;
  const had = await sameAs(ctx, plugin, list);
  if (had) {
    if (had.digest === await digestOf(plugin)) return had;
    throw failure("invalid", `“${title}” ${had.version} is installed here already: update it.`, {
      public: true,
    });
  }
  mustSuit(plugin, list);
  await onceEach(ctx, { plugin: name, title }, list);
  // Kept first: its parts are made where it is.
  const record = await save(ctx, await started(ctx, plugin, list));
  await settle(ctx, plugin, record, { running, without });
  await answersIn(ctx, plugin, record, !!answers);
  return await save(ctx, record);
}

/** The plugin's first words for whoever installed it, with its parts' names in them. */
export const startOf = async (ctx: Context, plugin: Plugin, record: Install) =>
  plugin.manifest.start &&
  filled(plugin.manifest.start, calledIn(plugin, await namesOf(ctx, plugin, record), record.in));
