/**
 * What plugins keep, brought to what this release says of it: workflows'
 * name (up to rc.134 they went by `board`), and who has an install, a list
 * (`in`) where there was one space, or `*`, the whole org.
 *
 * A record alone says both (`reshapes`): its parts are by kind, so `boards`
 * is `workflows` there. The whole org's had its guests too, as its agents
 * and skills do; what it brought to a space hung from it, on a record of the
 * space's (`under`), which the upgrade makes that space's own (`apart`).
 *
 * The rest of the rename needs more than the record (`upgraded`, once those of the
 * workflows feature have renamed what it made). A hash tells a part someone
 * changed from one that's as the plugin wrote it, and the rename is nobody's
 * change: a part whose hash was right before has it taken again. Part of what
 * was agreed to is a hash too, of filters that say `doc.board`: what the
 * plugin the app offers says still, but for the names, stays agreed.
 */
import type { Context, Doc, Reshape } from "pairz";
import {
  ALL,
  GUESTS,
  OUT,
  placesOf,
  type Seen,
  spacesOn,
  tidy,
} from "pairz/features/spaces/contract";
import type { ByPart, Import, Install } from "../contract.ts";
import { answersIn } from "./answers.ts";
import { KINDS } from "./kinds.ts";
import { offeredTo, pluginsOf } from "./offered.ts";
import type { Plugin } from "./plugin.ts";
import { hashOf, installsIn, installsOf, plain } from "./record.ts";
import { termsOf } from "./terms.ts";

type Json = Record<string, unknown>;

/** How many at a time. */
const PAGE = 100;

/** A record's parts of one kind, under another name for it. */
const kindAs = (from: string, to: string) => (doc: Doc): Doc => {
  const kept = ["parts", "hashes", "said", "found"].filter((field) =>
    Object.hasOwn((doc[field] ?? {}) as Json, from)
  );
  const moved = kept.map((field) => {
    const { [from]: its, ...others } = doc[field] as Json;
    return [field, { ...others, [to]: its }];
  });
  return { ...doc, ...Object.fromEntries(moved) };
};

const workflows = kindAs("boards", "workflows");
const boards = kindAs("workflows", "boards");

/** Who has it, a list, from the space it was in. */
function listed(doc: Doc): Doc {
  const { space, scope: _, team: __, ...rest } = workflows(doc);
  return space === undefined
    ? rest as Doc
    : { ...rest, in: space === ALL ? [ALL, GUESTS] : [space] } as Doc;
}

/** The one place it's in again: all of them, or the first space it names. */
function placed(doc: Doc): Doc {
  const { in: list, ...rest } = boards(doc) as Doc & { in: Seen };
  if (!list.includes(ALL)) return { ...rest, space: spacesOn(list)[0], scope: "space" } as Doc;
  const { uses = {} } = (rest.parts ?? {}) as Install["parts"];
  return { ...rest, space: ALL, scope: "org", team: Object.values(uses) } as Doc;
}

export const reshapes: Record<string, Reshape> = {
  "pluginInstall.workflows": {
    collection: "pluginInstall",
    doc: (doc) => Array.isArray(doc.in) ? undefined : listed(doc),
    back: (doc) => Array.isArray(doc.in) ? placed(doc) : undefined,
  },
};

/**
 * Has the app's agents that the whole org's plugins brought work in every space to come too: each
 * says so itself now, where the install's record did. Where one doesn't work by now somebody took
 * it out, so there it stays out; and one the org took off everywhere stays off.
 */
export async function everywhere(ctx: Context): Promise<number> {
  const system = ctx.as();
  const installs = await installsIn(system, { in: ALL, "parts.uses": { $exists: true } });
  const spaces = (await system.db.collection("space").find({}, { projection: { _id: 1 } }))
    .map(({ _id }) => _id);
  let agents = 0;
  for (const id of new Set(installs.flatMap(({ parts }) => Object.values(parts.uses!)))) {
    const now = await placesOf(system, id);
    const said = await system.db.collection("agent").findOne({ _id: id });
    if (now.includes(ALL) || (said && !now.length)) continue;
    const out = said ? spaces.filter((space) => !now.includes(space)) : [];
    await system.call("seen.set", {
      on: "agent",
      id,
      in: [ALL, GUESTS, ...out.map((space) => `${OUT}${space}`)],
    });
    agents++;
  }
  // And the one a plugin says to talk to first answers in new spaces, as the first of its team did.
  const offered = pluginsOf(system, "org");
  for (const install of installs) {
    const plugin = offered.find(({ manifest }) => manifest.name === install.plugin);
    if (plugin && install.state === "installed") await answersIn(system, plugin, install, false);
  }
  return agents;
}

/** What the whole org's kept for the spaces that turned it on. */
const SHARED = ["integrations", "uses", "skills", "agents"] as const;

/**
 * Makes each space's part of what the whole org had an install of its own, which goes on with its
 * workflows, their cards, its routines and its prices, all as they are. What the org's keeps for
 * it was there before (`found`), so it stays the org's; and the org's is for the other spaces.
 * Answers how many: again, none.
 */
export async function apart(ctx: Context): Promise<number> {
  const installs = installsOf(ctx.as());
  type Hung = Install & { under?: string };
  let spaces = 0;
  for (;;) {
    const page = await installs.find({ under: { $exists: true } }, { limit: PAGE }) as Hung[];
    for (const { _id, under, ...record } of page) {
      await ctx.as().transaction(async ({ db }) => {
        const all = db.collection<Install>("pluginInstall");
        const over = await all.findOne({ _id: under }) as Install | null;
        if (over?.state === "installed" && record.state === "installed") {
          for (const kind of SHARED) {
            const its = over.parts[kind];
            if (!its) continue;
            for (const field of ["parts", "hashes", "said"] as const) {
              const kept: ByPart<unknown> = record[field];
              kept[kind] = { ...kept[kind], ...over[field][kind] };
            }
            record.found[kind] = Object.fromEntries(Object.keys(its).map((key) => [key, true]));
          }
          const left = spacesOn(record.in).map((space) => `${OUT}${space}`);
          const list = tidy([...over.in, ...left])!;
          await all.updateOne({ _id: over._id }, { $set: { in: list } });
        }
        await all.replaceOne({ _id }, record as Install);
      });
      spaces++;
    }
    if (page.length < PAGE) return spaces;
  }
}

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
      const now = await kind.read(ctx, id, record.in);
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
  const plugin = await offeredTo(ctx, record.plugin, record.in);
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
