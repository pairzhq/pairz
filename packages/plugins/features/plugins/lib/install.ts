/**
 * Installing a plugin: what's wrong with it said all together, before
 * anything is made; then its parts, made as whoever installs it would by
 * hand (./settle.ts). One that was removed finds the boards it left, with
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
import { digestOf, installId, installsOf, save } from "./record.ts";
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
async function hangsFrom(ctx: Context, plugin: Plugin, own: Install | null, digest: string) {
  const over = await orgWide(ctx, plugin.manifest.name);
  if (!over || own && own.state !== "removed" && !own.under) return undefined;
  const { title } = plugin.manifest;
  const why = !inSpaces(plugin)
    ? `“${title}” is installed for the whole org already.`
    : over.state !== "installed"
    ? `“${title}” is being changed for the whole org: turn it on here once that's done.`
    : over.digest !== digest
    ? `“${title}” has a new version, which those who run the org update to first.`
    : undefined;
  if (why) throw failure("invalid", why, { public: true });
  return over._id;
}

/** Throws where spaces have the plugin by themselves: the whole org's agents would double theirs. */
async function noneOfTheirOwn(ctx: Context, { manifest: { name, title } }: Plugin) {
  const own = (await installsOf(ctx).find({ plugin: name, scope: "space" }) as Install[])
    .filter((one) => one.state !== "removed" && !one.under);
  if (!own.length) return;
  const spaces = await ctx.db.collection<{ name: string }>("space").find({
    _id: { $in: own.map((one) => one.space) },
  });
  throw failure(
    "invalid",
    `“${title}” is installed by itself in ${spaces.map((space) => space.name).join(", ")}: ` +
      "remove it there first. Its boards stay, and it finds them once it's turned on there again.",
    { public: true },
  );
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
  const _id = installId(name, space);
  const digest = await digestOf(plugin);
  const before = await installsOf(ctx).findOne({ _id }) as Install | null;
  if (before?.state === "installed" && before.digest === digest) return before;
  const refused = before && {
    installed: `“${title}” ${before.version} is installed here already: update it.`,
    updating: `“${title}” is being updated here: go on with that.`,
    removing: `“${title}” is being removed here: go on with that first.`,
    installing: undefined,
    removed: undefined,
  }[before.state];
  if (refused) throw failure("invalid", refused, { public: true });
  const under = space === ORG ? undefined : await hangsFrom(ctx, plugin, before, digest);
  if (space === ORG) await noneOfTheirOwn(ctx, plugin);
  await mustWork(ctx, plugin);

  const by = byOf(ctx);
  const now = { version, title, digest, agreed: await termsOf(plugin) };
  const fresh = {
    ...now,
    by,
    state: "installing" as const,
    problem: "",
    found: {},
    tried: {},
    at: new Date().toISOString(),
    under: under ?? "",
    // Said before its agents join the spaces there are: one made meanwhile starts with them.
    ...(space === ORG ? { team: teamFrom(plugin) } : {}),
  };
  if (!before) {
    await installsOf(ctx).insertOne({
      ...fresh,
      _id,
      plugin: name,
      scope: space === ORG ? "org" : "space",
      space,
      parts: {},
      hashes: {},
      said: {},
      rev: 0,
    } as Install).catch((error) => {
      // Someone started it a moment before: this goes on with theirs.
      if ((error as { code?: string }).code !== "duplicate_key") throw error;
    });
  }
  const again = before?.state === "removed" ? await left(ctx, before) : undefined;
  // A plugin that changed while its install was stopped: what's there is brought to it.
  const record = await save(
    ctx,
    _id,
    (record) =>
      record.state === "removed"
        ? { ...fresh, ...again }
        : record.digest === digest
        ? undefined
        : now,
  );
  return await settle(ctx, plugin, record, {
    state: "installing",
    by,
    running,
    last: async (now) =>
      await answersIn(
        ctx,
        plugin,
        { space, parts: await partsThere(ctx, now) },
        answers && space !== ORG,
      ),
  });
}

/** The plugin's first words for whoever installed it, with its parts' names in them. */
export const startOf = async (ctx: Context, plugin: Plugin, record?: Install | null) =>
  plugin.manifest.start &&
  filled(
    plugin.manifest.start,
    await namesOf(ctx, plugin, record ?? { scope: "space", parts: {} }),
  );
