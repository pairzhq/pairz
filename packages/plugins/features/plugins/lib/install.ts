/**
 * Installing a plugin: what's wrong with it said all together, before
 * anything is made; then its parts, made as whoever installs it would by
 * hand (./settle.ts). One that was removed finds the workflows it left, with
 * their cards, and its prices keep the names they had, so what was charged
 * for a card once isn't again. In `*`, it's the whole org's (./org.ts), and
 * each space then turns it on: an install there of only what's the space's.
 */
import { type Context, failure } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { ByPart, Install } from "../contract.ts";
import { appOf } from "./app.ts";
import { unapproved } from "./approved.ts";
import { check, problemsSaid } from "./check.ts";
import { KINDS } from "./kinds.ts";
import { filled } from "./names.ts";
import { held } from "./outside/held.ts";
import { answersIn, byOf, inSpaces, orgWide, teamFrom } from "./org.ts";
import type { Plugin } from "./plugin.ts";
import { digestOf, installId, installsIn, installsOf, save } from "./record.ts";
import { namesOf, partsThere, settle } from "./settle.ts";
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
      if (!await lasting?.again(ctx, id, record.space)) continue;
      for (const field of ["parts", "hashes", "said"] as const) {
        const kept: ByPart<unknown> = again[field];
        kept[kind] = { ...kept[kind], [key]: record[field][kind]![key] };
      }
    }
  }
  return again;
}

/**
 * The whole org's install that one in `space` hangs from, if the org has the
 * plugin and the space hasn't its own; or why it can't be turned on there now.
 */
async function hangsFrom(ctx: Context, plugin: Plugin, digest: string) {
  const over = await orgWide(ctx, plugin.manifest.name);
  if (!over) return undefined;
  const { title } = plugin.manifest;
  const why = !inSpaces(plugin)
    ? `“${title}” is installed for the whole org already.`
    : over.digest !== digest
    ? `“${title}” has a new version, which those who run the org update to first.`
    : undefined;
  if (why) throw failure("invalid", why, { public: true });
  return over._id;
}

/** Throws where spaces have the plugin by themselves: the whole org's agents would double theirs. */
async function noneOfTheirOwn(ctx: Context, { manifest: { name, title } }: Plugin) {
  const own = (await installsIn(ctx, { plugin: name, scope: "space" })).filter((one) => !one.under);
  if (!own.length) return;
  const spaces = await ctx.db.collection<{ name: string }>("space").find({
    _id: { $in: own.map((one) => one.space) },
  });
  throw failure(
    "invalid",
    `“${title}” is installed by itself in ${spaces.map((space) => space.name).join(", ")}: ` +
      "remove it there first. Its workflows stay, and it finds them once it's turned on there again.",
    { public: true },
  );
}

/**
 * Installs `plugin` in `space` (or `*`, the whole org), as the caller.
 * `answers`: the agent it says to talk to first is the space's default responder.
 */
export async function install(
  ctx: Context,
  plugin: Plugin,
  space: string,
  how: { running?: boolean; answers?: boolean } = {},
): Promise<Install> {
  const { name } = plugin.manifest;
  const before = await installsOf(ctx).findOne({ _id: installId(name, space) }) as Install | null;
  let record = before;
  if (record?.state !== "installed" || record.digest !== await digestOf(plugin)) {
    if (record?.state !== "installed") await mustWork(ctx, plugin);
    record = await change(ctx, plugin, { work: "install", space, ...how });
  }
  // The whole org's, a space at a time: chats go on meanwhile.
  if (space === ORG) {
    await answersIn(ctx, plugin, { space, parts: await partsThere(ctx, record) }, false);
  }
  return record;
}

/**
 * Has `plugin.change` do it, then asks the servers of its that nobody signs in to for their tools,
 * which a transaction can't wait for: one that doesn't answer says so where it's managed.
 */
export async function change(
  ctx: Context,
  { manifest: { name: plugin, integrations = [] } }: Plugin,
  how: { work: "install" | "update"; space: string; [how: string]: unknown },
): Promise<Install> {
  const record = await ctx.call<Install>("plugin.change", { plugin, ...how });
  for (const { name, mode } of integrations) {
    const server = record.parts.integrations?.[name];
    if (mode !== "none" || !server || record.found.integrations?.[name]) continue;
    await ctx.call("mcp.refresh", { server }).catch(() => {});
  }
  return record;
}

/** Installing it, in `plugin.change`'s transaction. */
export async function installing(
  ctx: Context,
  plugin: Plugin,
  space: string,
  { running, answers }: { running?: boolean; answers?: boolean },
): Promise<Install> {
  const { name, title = name, version } = plugin.manifest;
  const _id = installId(name, space);
  const digest = await digestOf(plugin);
  const before = await installsOf(ctx).findOne({ _id }) as Install | null;
  if (before?.state === "installed") {
    if (before.digest === digest) return before;
    throw failure(
      "invalid",
      `“${title}” ${before.version} is installed here already: update it.`,
      { public: true },
    );
  }
  const under = space === ORG ? undefined : await hangsFrom(ctx, plugin, digest);
  if (space === ORG) await noneOfTheirOwn(ctx, plugin);
  const at = new Date().toISOString();
  const record: Install = {
    _id,
    plugin: name,
    title,
    version,
    digest,
    scope: space === ORG ? "org" : "space",
    space,
    by: byOf(ctx),
    state: "installed",
    agreed: await termsOf(plugin),
    ...(before ? await left(ctx, before) : { parts: {}, hashes: {}, said: {} }),
    found: {},
    ...(under ? { under } : {}),
    ...(space === ORG ? { team: teamFrom(plugin) } : {}),
    at,
    installed: at,
  };
  await settle(ctx, plugin, record, { running });
  if (space !== ORG) {
    await answersIn(ctx, plugin, { space, parts: await partsThere(ctx, record) }, !!answers);
  }
  return await save(ctx, record);
}

/** The plugin's first words for whoever installed it, with its parts' names in them. */
export const startOf = async (ctx: Context, plugin: Plugin, record: Install) =>
  plugin.manifest.start && filled(plugin.manifest.start, await namesOf(ctx, plugin, record));
