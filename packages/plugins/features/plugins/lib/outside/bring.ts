/**
 * Bringing a plugin from outside: reads its source at one exact commit or
 * version, turns it into a plugin's files, and keeps that copy waiting for a
 * yes. And looking for something newer, which is brought the same way and
 * waits the same, while the approved copy goes on as it is.
 */
import type { Context } from "pairz";
import type { Import, ImportCopy } from "../../contract.ts";
import { installId } from "../record.ts";
import type { Address } from "./address.ts";
import { refused, settingsOf } from "./get.ts";
import { fromGithub, newerOnGithub } from "./github.ts";
import { filesIn, importsOf, keep, sameFiles, tidy } from "./imports.ts";
import { warnsFirst } from "./left.ts";
import { fromRegistry, listingOf, metaOf } from "./registry.ts";
import { filesOf, nameFor, sameSource, type Source } from "./source.ts";
import { type Turned, turned } from "./turned.ts";

/** The most plugins from outside one space keeps. */
const MOST = 100;
/** The most of what's left out that's kept: what warns of something, whatever else there is. */
const LEFT = 300;

/** Throws where the app doesn't bring plugins from outside. */
export function mustBeOn(ctx: Pick<Context, "resources">): void {
  if (!settingsOf(ctx)) throw refused("off", "This app doesn't bring plugins from outside.");
}

/** What's at an address now, turned into a plugin, and exactly where that is. */
async function read(ctx: Context, address: Address): Promise<{ made: Turned; source: Source }> {
  if (address.from === "registry") return await fromRegistry(ctx, address);
  const { folder, source } = await fromGithub(ctx, address);
  return { made: await turned(folder), source };
}

/** Keeps what was read as the copy that waits; the record as it is then. */
async function wait(
  ctx: Context,
  { made, source }: { made: Turned; source: Source },
  { space, by, plugin }: { space: string; by: string; plugin?: string },
): Promise<Import> {
  const name = plugin ?? await nameFor(made.manifest.name, source);
  const _id = installId(name, space);
  const files = await filesOf(made, source, name);
  const imports = importsOf(ctx);
  const before = await imports.findOne({ _id });
  const its = before?.approved ?? before?.waiting;
  // What was approved of one source is nothing to go by for another that has its name.
  if (its && !sameSource(its.source, source)) {
    throw refused(
      "moved",
      `${source.from === "github" ? source.repo : source.name} isn't where “${before!.title}” ` +
        "came from, though it has its name: forget that one first, to bring this.",
    );
  }
  if (made.manifest.agents.length) {
    const found = await ctx.as().db.collection<{ kind?: string }>("space").findOne({ _id: space });
    if (found?.kind === "personal") {
      throw refused(
        "invalid",
        "It has agents, and one from outside doesn't work in a Personal space: bring it to another.",
      );
    }
  }
  const checked = new Date().toISOString();
  for (const copy of [before?.approved, before?.waiting]) {
    const its = copy && await filesIn(ctx, _id, copy.digest);
    if (!its || !sameFiles(its, files)) continue;
    // Nothing new: what waited, if it was another, isn't the newest any more.
    const change = copy === before!.approved
      ? { $set: { checked }, $unset: { waiting: "", problem: "", gone: "" } }
      : { $set: { checked }, $unset: { problem: "", gone: "" } };
    await imports.updateOne({ _id }, change);
    const now = await imports.findOne({ _id });
    if (now) await tidy(ctx, now, _id);
    return now ?? before!;
  }
  if (!before && (await imports.find({ space })).length >= MOST) {
    throw refused("invalid", `A space keeps ${MOST} plugins from outside at most.`);
  }
  const { version } = JSON.parse(files["plugin.json"]);
  if (plugin && before && before.refused === version) {
    await imports.updateOne({ _id }, { $set: { checked }, $unset: { problem: "" } });
    return before;
  }
  const digest = await keep(ctx, _id, files);
  const waiting: ImportCopy = {
    digest,
    version,
    source,
    ...(made.license ? { license: made.license } : {}),
    left: warnsFirst(made.left).slice(0, LEFT),
    scripts: made.scripts,
    by,
    at: checked,
  };
  await imports.updateOne({ _id }, {
    $set: { waiting, checked, ...(before ? {} : { title: made.manifest.title }) },
    $setOnInsert: { plugin: name, space, by, at: checked },
    $unset: { problem: "", gone: "", refused: "" },
  }, { upsert: true });
  const now = (await imports.findOne({ _id }))!;
  await tidy(ctx, now, _id);
  return now;
}

/** Brings what's at an address to a space, where it waits. */
export async function bring(
  ctx: Context,
  address: Address,
  where: { space: string; by: string },
): Promise<Import> {
  mustBeOn(ctx);
  return await wait(ctx, await read(ctx, address), where);
}

/**
 * Looks for something newer than the copy there is: found, it waits; the record as it is then.
 * What's wrong with its source is kept on it, for someone to see; one that's asked too much
 * right now (`busy`) is thrown.
 */
export async function renew(ctx: Context, record: Import, by: string): Promise<Import> {
  mustBeOn(ctx);
  const imports = importsOf(ctx);
  const { _id, space, plugin } = record;
  const { source } = record.waiting ?? record.approved!;
  const say = async (change: Pick<Import, "problem" | "gone">) => {
    await imports.updateOne({ _id }, {
      $set: { checked: new Date().toISOString(), ...change },
      // There again, it isn't gone any more.
      ...(change.problem ? {} : { $unset: { problem: "", ...(change.gone ? {} : { gone: "" }) } }),
    });
    return (await imports.findOne({ _id })) ?? record;
  };
  try {
    if (source.from === "registry") {
      const listing = await listingOf(ctx, source.name);
      if (metaOf(listing).status === "deleted") {
        return await say({ gone: record.gone ?? new Date().toISOString() });
      }
      if (listing.server.version === source.version) return await say({});
      return await wait(ctx, await fromRegistry(ctx, { from: "registry", name: source.name }), {
        space,
        plugin,
        by,
      });
    }
    const address = await newerOnGithub(ctx, source);
    if (!address) return await say({});
    return await wait(ctx, await read(ctx, address), { space, plugin, by });
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    // It wasn't looked for at all: nothing is known of it, and whoever asks waits.
    if (code === "busy") throw error;
    return await say({ problem: code ? message : "It couldn't be looked for." });
  }
}
