/**
 * Another version of an installed plugin: what it would do, for a person to
 * read before (`updateOf`), and doing it. What nobody changed is replaced;
 * what someone changed stays, with the plugin's own offered beside it, to
 * be taken part by part. One that reaches or charges more than what was
 * agreed to changes nothing until someone says yes to that version by name.
 */
import { type Context, failure } from "pairz";
import type { Install, Named, Offer, Update } from "../contract.ts";
import { differences } from "./differ.ts";
import { change, mustWork } from "./install.ts";
import type { Part, PartKind } from "./kinds/kind.ts";
import type { Plugin } from "./plugin.ts";
import { digestOf, installsOf, save } from "./record.ts";
import {
  changedSince,
  missing,
  nameOf,
  partsOf,
  placeOf,
  recorded,
  settle,
  type Standing,
  standingOf,
} from "./settle.ts";
import { asksOf, asksSaid, termsOf } from "./terms.ts";

type Held = { kind: PartKind; part: Part; standing: Standing };

const named = ({ kind, part }: Pick<Held, "kind" | "part">): Named => ({
  part: nameOf(kind.kind, part.key),
  kind: kind.kind,
  name: part.title,
});

/** Each part of a plugin, held against what's installed. */
async function heldOf(ctx: Context, plugin: Plugin, record: Install): Promise<Held[]> {
  const place = await placeOf(ctx, plugin, record);
  return await Promise.all(
    partsOf(plugin).map(async (one) => ({
      ...one,
      standing: await standingOf(ctx, one, record, place),
    })),
  );
}

/** Whether a part is someone's own by now, which another version leaves as it is. */
const theirs = ({ kind, standing: { is } }: Held) =>
  !kind.lasting && (is === "changed" || is === "gone");

/** What the plugin says of each part someone changed, beside what's there. */
const offersOf = (held: Held[]): Offer[] =>
  held.filter(theirs).map((one) => ({
    ...named(one),
    ...(one.standing.is === "gone" ? { gone: true as const } : {}),
    differences: differences(one.standing.now, one.standing.would),
  }));

/** What it would do to the parts of one install. */
async function changesOf(ctx: Context, plugin: Plugin, record: Install) {
  const held = await heldOf(ctx, plugin, record);
  // What it charges is said by itself, in its asks.
  const seen = held.filter(({ kind }) => kind.kind !== "prices");
  const list = (is: (one: Held) => boolean) => seen.filter(is).map(named);
  const drops: Named[] = [];
  for (const [kind, key] of recorded(record)) {
    if (kind.lasting || kind.kind === "prices" || record.found[kind.kind]?.[key]) continue;
    if (held.some((one) => one.kind === kind && one.part.key === key)) continue;
    if (await changedSince(ctx, kind, key, record)) continue;
    drops.push({ part: nameOf(kind.kind, key), kind: kind.kind, name: key });
  }
  return {
    adds: list(({ standing }) => standing.is === "missing"),
    changes: list((one) =>
      one.standing.is === "behind" || (!!one.kind.lasting && one.standing.is === "changed")
    ),
    drops,
    keeps: list(theirs),
  };
}

/** Whether there's anything to bring to an install: another version, or parts it hasn't yet. */
export const behind = async (plugin: Plugin, record: Install): Promise<boolean> =>
  await digestOf(plugin) !== record.digest || missing(plugin, record);

/** What the version offered would do to an install, and what's offered of the one that's there. */
export async function updateOf(
  ctx: Context,
  plugin: Plugin,
  record: Install,
): Promise<{ update?: Update; offers: Offer[] }> {
  if (!await behind(plugin, record)) {
    return { offers: offersOf(await heldOf(ctx, plugin, record)) };
  }
  const asks = asksOf(record.agreed, await termsOf(plugin));
  return {
    update: {
      version: plugin.manifest.version,
      ...await changesOf(ctx, plugin, record),
      ...(asks ? { asks } : {}),
    },
    offers: [],
  };
}

type How = { confirm?: string; take?: string[]; running?: boolean };

/** Brings an install to the version offered, as the caller. */
export async function update(
  ctx: Context,
  plugin: Plugin,
  record: Install,
  how: How = {},
): Promise<Install> {
  if (!await behind(plugin, record) && !how.take?.length) return record;
  await mustWork(ctx, plugin);
  return await change(ctx, plugin, { work: "update", install: record._id, ...how });
}

/** Updating it, in `plugin.change`'s transaction. */
export async function updating(
  ctx: Context,
  plugin: Plugin,
  install: string,
  { confirm, take = [], running }: How,
): Promise<Install> {
  const { name, title = name, version } = plugin.manifest;
  const record = await installsOf(ctx).findOne({ _id: install }) as Install | null;
  if (record?.state !== "installed") throw notInstalled(title);
  if (!await behind(plugin, record) && !take.length) return record;
  const parts = partsOf(plugin).map(({ kind, part }) => nameOf(kind.kind, part.key));
  const unknown = take.filter((one) => !parts.includes(one));
  if (unknown.length) {
    throw failure("invalid", `“${title}” has no part called ${unknown.join(", ")}.`, {
      public: true,
    });
  }
  const agreed = await termsOf(plugin);
  const asks = asksOf(record.agreed, agreed);
  if (asks && confirm !== version) {
    throw failure(
      "needs_confirm",
      `“${title}” ${version} reaches or charges more than ${record.version}, so it asks first:\n` +
        `${asksSaid(asks)}\nConfirm version ${version} to update to it.`,
      { public: true, detail: { version } },
    );
  }
  const now = {
    version,
    title,
    digest: await digestOf(plugin),
    agreed,
    updated: new Date().toISOString(),
  };
  await settle(ctx, plugin, Object.assign(record, now), { take, running });
  return await save(ctx, record);
}

/** What's said of an update to what isn't there. */
export const notInstalled = (title: string) =>
  failure("invalid", `“${title}” isn't installed here to update.`, { public: true });
