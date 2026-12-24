/**
 * Another version of an installed plugin: what it would do, for a person to
 * read before (`updateOf`), and doing it. What nobody changed is replaced;
 * what someone changed stays, with the plugin's own offered beside it, to
 * be taken part by part. One that reaches or charges more than what was
 * agreed to changes nothing until someone says yes to that version by name.
 */
import { type Context, failure } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Install, Named, Offer, Update } from "../contract.ts";
import { differences } from "./differ.ts";
import { mustWork } from "./install.ts";
import type { Part, PartKind } from "./kinds/kind.ts";
import { byOf, putAway, spacesOf, teamFrom } from "./org.ts";
import type { Plugin } from "./plugin.ts";
import { digestOf, installId, installsOf, save } from "./record.ts";
import {
  above,
  changedSince,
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
    partsOf(plugin, record).map(async (one) => ({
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

/** The spaces that use one of the whole org's and are in use: it's brought to each. */
async function inUse(ctx: Context, record: Install): Promise<Install[]> {
  if (record.scope !== "org") return [];
  const all = await spacesOf(ctx, record._id);
  const away = await putAway(ctx, all.map((one) => one.space));
  return all.filter((one) => one.state !== "removing" && !away.has(one.space));
}

/** What the version offered would do to an install, and what's offered of the one that's there. */
export async function updateOf(
  ctx: Context,
  plugin: Plugin,
  record: Install,
): Promise<{ update?: Update; offers: Offer[] }> {
  if (await digestOf(plugin) === record.digest) {
    return { offers: offersOf(await heldOf(ctx, plugin, record)) };
  }
  const all: Awaited<ReturnType<typeof changesOf>>[] = [];
  for (const one of [record, ...await inUse(ctx, record)]) {
    all.push(await changesOf(ctx, plugin, one));
  }
  /** Each part once, however many spaces have it. */
  const once = (list: "adds" | "changes" | "drops" | "keeps") => [
    ...new Map(all.flatMap((one) => one[list]).map((one) => [one.part, one])).values(),
  ];
  const asks = asksOf(record.agreed, await termsOf(plugin));
  return {
    update: {
      version: plugin.manifest.version,
      adds: once("adds"),
      changes: once("changes"),
      drops: once("drops"),
      keeps: once("keeps"),
      ...(asks ? { asks } : {}),
    },
    offers: [],
  };
}

/**
 * Brings what's installed in `space` to the version offered, as the caller;
 * the whole org's, in `*`, with every space that uses it. A space that was
 * put away then is brought up to date by those who manage it, once it's back:
 * what the version asks was agreed to for the org.
 */
export async function update(
  ctx: Context,
  plugin: Plugin,
  space: string,
  { confirm, take = [] }: { confirm?: string; take?: string[] } = {},
): Promise<Install> {
  const { name, title = name, version } = plugin.manifest;
  const _id = installId(name, space);
  const digest = await digestOf(plugin);
  const before = await installsOf(ctx).findOne({ _id }) as Install | null;
  if (before?.state !== "installed" && before?.state !== "updating") {
    throw failure("invalid", `“${title}” isn't installed here to update.`, { public: true });
  }
  if (before.state === "installed" && before.digest === digest && !take.length) return before;
  const over = await above(ctx, before);
  if (over && before.digest !== digest && over.digest !== digest) {
    throw failure("invalid", `Those who run the org update “${title}”, for every space.`, {
      public: true,
    });
  }
  const parts = partsOf(plugin, before).map(({ kind, part }) => nameOf(kind.kind, part.key));
  const unknown = take.filter((one) => !parts.includes(one));
  if (unknown.length) {
    throw failure("invalid", `“${title}” has no part called ${unknown.join(", ")}.`, {
      public: true,
    });
  }
  await mustWork(ctx, plugin);
  const agreed = await termsOf(plugin);
  const asks = asksOf((over ?? before).agreed, agreed);
  if (asks && confirm !== version) {
    throw failure(
      "needs_confirm",
      `“${title}” ${version} reaches or charges more than ${before.version}, so it asks first:\n` +
        `${asksSaid(asks)}\nConfirm version ${version} to update to it.`,
      { public: true, detail: { version } },
    );
  }
  const now = { version, title, digest, agreed, problem: "" };
  const by = byOf(ctx);
  const record = await save(ctx, _id, ({ team }) => ({
    ...now,
    state: "updating",
    ...(space === ORG ? { team: teamFrom(plugin, team) } : {}),
  }), "updating");
  return await settle(ctx, plugin, record, {
    state: "updating",
    by,
    take,
    async last() {
      for (const one of await inUse(ctx, record)) {
        if (one.state === "installed" && one.digest === digest) continue;
        const state = one.state === "installing" ? "installing" as const : "updating" as const;
        const its = await save(ctx, one._id, () => ({ ...now, state }), state);
        await settle(ctx, plugin, its, { state, by });
      }
    },
  });
}
