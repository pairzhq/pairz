/**
 * What plugins keep, brought to workflows' name (up to rc.134 they went by
 * `board`). An install's record keeps its parts by kind, so `boards` is
 * `workflows` there (`reshapes`: the record alone says it).
 *
 * The rest needs more than the record (`upgraded`, once those of the
 * workflows feature have renamed what it made). A hash tells a part someone
 * changed from one that's as the plugin wrote it, and the rename is nobody's
 * change: a part whose hash was right before has it taken again. Part of what
 * was agreed to is a hash too, of filters that say `doc.board`: what the
 * plugin the app offers says still, but for the names, stays agreed.
 */
import type { Context, Doc, Reshape } from "pairz";
import type { ByPart, Import, Install } from "../contract.ts";
import { KINDS } from "./kinds.ts";
import { offered } from "./offered.ts";
import type { Plugin } from "./plugin.ts";
import { hashOf, installsOf, plain } from "./record.ts";
import { termsOf } from "./terms.ts";

type Json = Record<string, unknown>;

/** A record's parts of one kind, under another name for it. */
const kindAs = (from: string, to: string) => (doc: Doc): Doc | undefined => {
  const kept = ["parts", "hashes", "said", "found"].filter((field) =>
    Object.hasOwn((doc[field] ?? {}) as Json, from)
  );
  if (!kept.length) return undefined;
  const moved = kept.map((field) => {
    const { [from]: its, ...others } = doc[field] as Json;
    return [field, { ...others, [to]: its }];
  });
  return { ...doc, ...Object.fromEntries(moved) };
};

export const reshapes: Record<string, Reshape> = {
  "pluginInstall.workflows": {
    collection: "pluginInstall",
    doc: kindAs("boards", "workflows"),
    back: kindAs("workflows", "boards"),
  },
};

/** What a part is kept in, for those that may say it. */
const KEPT = { routines: "routine", agents: "agent", prices: "priceRule" } as const;

/** A document as the release before kept it, or (`back: false`) as this one does. */
const said = <T>(ctx: Context, collection: string, doc: T, back = true) =>
  ctx.call<T>("workflow.renamed", { collection, doc, back });

/** A plugin as the release before would have read it, with what its terms are made from. */
async function before(ctx: Context, plugin: Plugin): Promise<Plugin> {
  const each = <T>(all: T[], as: (one: T) => Promise<T>) => Promise.all(all.map(as));
  const { routines = [], prices = [] } = plugin.manifest;
  // What its own names stand for is said in braces, which only a plugin has.
  const braces = <T>(value: T): T =>
    JSON.parse(JSON.stringify(value).replaceAll("{{workflow.", "{{board."));
  return {
    ...plugin,
    agents: Object.fromEntries(
      await each(
        Object.entries(plugin.agents),
        async ([key, agent]) => [key, await said(ctx, "agent", agent)],
      ),
    ),
    manifest: {
      ...plugin.manifest,
      routines: braces(await each(routines, (one) => said(ctx, "routine", one))),
      prices: braces(await each(prices, (one) => said(ctx, "priceRule", one))),
    },
  };
}

/** The hashes of a record's parts that are as the plugin wrote them, taken again. */
async function hashesOf(ctx: Context, record: Install): Promise<ByPart<string>> {
  const hashes: ByPart<string> = { ...record.hashes };
  for (const kind of KINDS) {
    const collection = (KEPT as Record<string, string>)[kind.kind];
    if (!collection) continue;
    for (const [key, id] of Object.entries(record.parts[kind.kind] ?? {})) {
      const now = await kind.read(ctx, id, record.space);
      const kept = record.hashes[kind.kind]?.[key];
      if (!now || await hashOf(await said(ctx, collection, now)) !== kept) continue;
      hashes[kind.kind] = { ...hashes[kind.kind], [key]: await hashOf(now) };
    }
  }
  return hashes;
}

/**
 * What was agreed to, as this release says it: its tools and events by their names, and the hash
 * of each start and charge that the plugin the app offers has still, but for the names.
 */
async function agreedOf(ctx: Context, record: Install): Promise<Install["agreed"]> {
  const { agreed } = record;
  const { tools } = await said(ctx, "agent", { tools: agreed.tools }, false);
  const { on: events } = await said(ctx, "priceRule", { on: agreed.events }, false);
  const plugin = await offered(ctx, record.plugin, record.space).catch(() => undefined);
  const [was, now] = plugin
    ? [await termsOf(await before(ctx, plugin)), await termsOf(plugin)]
    : [agreed, agreed];
  const again = <T extends { name: string }>(had: T[], was: T[], now: T[], hash: keyof T): T[] =>
    had.map((one) => {
      const same = was.some((w) => w.name === one.name && w[hash] === one[hash]);
      return same ? { ...one, [hash]: now.find((n) => n.name === one.name)![hash] } : one;
    });
  return {
    ...agreed,
    tools,
    events,
    starts: again(agreed.starts, was.starts, now.starts, "when"),
    charges: again(agreed.charges, was.charges, now.charges, "rule"),
  };
}

/** How many at a time. */
const PAGE = 100;

/** Brings every record to the names, and answers how many it changed: again, none. */
export async function upgraded(ctx: Context): Promise<{ installs: number; imports: number }> {
  const done = { installs: 0, imports: 0 };
  // Without workflows, nothing was renamed.
  if (!ctx.describe().actions["workflow.renamed"]) return done;
  const system = ctx.as();
  const installs = installsOf(system);
  for (let after = "";;) {
    const page = await installs.find({ _id: { $gt: after } }, { sort: { _id: 1 }, limit: PAGE });
    for (const record of page as Install[]) {
      const now = {
        hashes: await hashesOf(system, record),
        agreed: await agreedOf(system, record),
      };
      after = record._id;
      if (plain(now) === plain({ hashes: record.hashes, agreed: record.agreed })) continue;
      await installs.updateOne({ _id: record._id }, { $set: now });
      done.installs++;
    }
    if (page.length < PAGE) break;
  }
  // The tools named for the agents of those from outside, as they were approved.
  const imports = system.db.collection<Import>("pluginImport");
  const picked = await imports.find({ "approved.picks.agents.0": { $exists: true } }, {
    projection: { "approved.picks": 1 },
  });
  for (const { _id, approved } of picked) {
    const { agents } = approved!.picks;
    const now = await Promise.all(agents.map((one) => said(system, "agent", one, false)));
    if (plain(now) === plain(agents)) continue;
    await imports.updateOne({ _id }, { $set: { "approved.picks.agents": now } });
    done.imports++;
  }
  return done;
}
