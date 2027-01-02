/**
 * What a new org starts with, installed by itself the first time it opens:
 * the plugin of the partner whose link brought it, when the app offers it and
 * that version is approved for them, else the app's (`pluginDefaults.org`),
 * else none. As the system, when nobody's waiting: a timer that runs once
 * (`plugin.start`) as the org's runtime first opens, before anyone's page.
 *
 * It's chosen once and kept (collections/pluginStart.ts), then installed as
 * any plugin is, whole or not at all: one that fails is tried again by the
 * timer, and again each time the org opens until it's done.
 *
 * **For the whole org, or in a space.** One that can be the whole org's is,
 * guests included; its routines come once somebody who runs the org is there,
 * since they run as somebody. One that's only a space's goes in the first space someone makes (their
 * Personal one, as their page opens), when it's made (the Processor
 * `plugin.start`), as that person: its routines run as somebody. Its agents
 * work nowhere else, so a partner's like that comes beside the app's own
 * (`team`), which the whole org has: no space starts with nobody to answer.
 *
 * **Orgs from before** start with nothing by themselves: an upgrade
 * (`plugin.before`) says so of every store with something on its record,
 * before the timer runs. To have the app's own agents be a plugin that they
 * have too, the app upgrades them with `plugin.adopt`.
 */
import type { Context } from "pairz";
import { ALL, GUESTS, may, ORG, type Seen } from "pairz/features/spaces/contract";
import type { Install, PluginDefaults } from "../contract.ts";
import type { Start } from "../collections/pluginStart.ts";
import { install, problemsOf } from "./install.ts";
import { pluginsOf } from "./offered.ts";
import type { Plugin } from "./plugin.ts";
import { installId, installsOf } from "./record.ts";
import { missing } from "./settle.ts";
import { update } from "./update.ts";

const ID = "org";
/** Who has what the whole org starts with: everyone, its guests too. */
const EVERYONE: Seen = [ALL, GUESTS];
type Scope = "org" | "space";

/** The `directory` resource's part this asks (`@pairz/directory`), where there's one. */
type Directory = {
  partner?(): Promise<
    {
      title: string;
      plugin?: string;
      plugins: { name: string; version?: string }[];
    } | null
  >;
};

export const startsOf = (system: Context) => system.db.collection<Start>("pluginStart");

/** What the org starts with, chosen now if it wasn't. */
async function chosen(system: Context): Promise<Start> {
  const starts = startsOf(system);
  const kept = await starts.findOne({ _id: ID }) as Start | null;
  if (kept) return kept;
  const partner = await (system.resources.directory as Directory | undefined)?.partner?.();
  const { org } = (system.resources.pluginDefaults ?? {}) as PluginDefaults;
  const theirs = partner?.plugins.find(({ name }) => name === partner.plugin);
  const wanted = [
    ...(theirs ? [{ ...theirs, partner: partner!.title }] : []),
    ...(org ? [{ name: org, version: undefined, partner: undefined }] : []),
  ];
  const at = new Date().toISOString();
  const pick = async (scopes: readonly Scope[], among = wanted) => {
    for (const { name, version, partner } of among) {
      for (const scope of scopes) {
        const plugin = pluginsOf(system, scope).find(({ manifest }) => manifest.name === name);
        // Another version than the one approved for the partner isn't theirs to bring.
        if (!plugin || (version !== undefined && version !== plugin.manifest.version)) continue;
        const problems = await problemsOf(system, plugin);
        if (scope === "org" && plugin.manifest.integrations?.length) {
          problems.push({
            at: "plugin.json: integrations",
            message: "someone who runs the org installs what it reaches outside",
          });
        }
        if (!problems.length) return { plugin: name, scope, ...(partner ? { partner } : {}) };
        console.warn(
          `plugins: a new org can't start with "${name}" (${scope}): ` +
            problems.map((p) => `${p.at}: ${p.message}`).join("; "),
        );
      }
    }
    return undefined;
  };
  const chose = await pick(["org", "space"]);
  // The app's, for the spaces a partner's isn't for.
  const team = chose?.partner && chose.scope === "space"
    ? (await pick(["org"], wanted.filter((one) => !one.partner)))?.plugin
    : undefined;
  await starts.updateOne({ _id: ID }, {
    $setOnInsert: { ...(chose ?? { done: at }), ...(team ? { team } : {}), at },
  }, { upsert: true });
  return await starts.findOne({ _id: ID }) as Start;
}

/** The space it goes in, and whom it's installed as there: the first with a person managing it. */
async function placeOf(system: Context, start: Start) {
  const seats = await system.db.collection<{ space: string; member: string }>("member").find({
    role: "manager",
    ...(start.space ? { space: start.space } : { space: { $ne: ORG } }),
  });
  const seat = seats.find(({ member }) => member.startsWith("person:"));
  if (!seat) return undefined;
  const starts = startsOf(system);
  await starts.updateOne({ _id: ID, space: { $exists: false } }, { $set: { space: seat.space } });
  const { space } = await starts.findOne({ _id: ID }) as Start;
  const owner = space === seat.space
    ? seat
    : seats.find((one) => one.space === space && one.member.startsWith("person:"));
  return owner && { space: space!, person: owner.member.slice("person:".length) };
}

/** Installs what the org starts with, or what's still to come of it; nothing once it's done. */
export async function start(ctx: Context): Promise<void> {
  const system = ctx.as();
  const chose = await chosen(system);
  if (chose.done || !chose.plugin || !chose.scope) return;
  const of = (scope: Scope, name?: string) =>
    pluginsOf(system, scope).find(({ manifest }) => manifest.name === name);
  const team = of("org", chose.team);
  if (team) await everywhere(system, team);
  const plugin = of(chose.scope, chose.plugin);
  // The app stopped offering it before it was done: what's there stays.
  if (plugin && !await installed(system, chose, plugin)) return;
  await startsOf(system).updateOne({ _id: ID }, { $set: { done: new Date().toISOString() } });
}

/**
 * Installs one for the whole org, unless they took it away while the rest was still to come; not
 * all of it yet, while nobody's there for its routines to run as.
 */
async function everywhere(system: Context, plugin: Plugin): Promise<boolean> {
  const had = await installsOf(system).findOne({
    _id: installId(plugin.manifest.name, EVERYONE),
  }) as Install | null;
  if (had?.state === "removed") return true;
  const record = had ??
    await install(system, plugin, EVERYONE, { answers: true, without: ["routines"] });
  if (!missing(plugin, record)) return true;
  const person = await owner(system);
  if (!person) return false;
  // On from the start: nobody is there to turn them on, and a plugin that waits does nothing.
  await update(person, plugin, record, { running: true });
  return true;
}

/** Someone who runs the org, as themselves. */
async function owner(system: Context): Promise<Context | undefined> {
  const seats = await system.db.collection<{ member: string }>("member").find({ space: ORG });
  for (const { member } of seats.filter((seat) => seat.member.startsWith("person:"))) {
    const person = system.as({ kind: "person", id: member.slice("person:".length), in: ORG });
    if (await may(person, "manage", ORG)) return person;
  }
  return undefined;
}

/** Whether it's all installed now; not yet, while there's no space, or nobody, for one that needs it. */
async function installed(system: Context, chose: Start, plugin: Plugin): Promise<boolean> {
  if (chose.scope === "org") return await everywhere(system, plugin);
  const place = await placeOf(system, chose);
  if (!place) return false;
  const person = system.as({ kind: "person", id: place.person, in: place.space });
  // On from the start, as the whole org's.
  await install(person, plugin, [place.space], { answers: true, running: true });
  return true;
}

/** Marks an org that opened before it could start with a plugin: none is installed by itself. */
export async function before(ctx: Context, more: Partial<Start> = {}): Promise<void> {
  const at = new Date().toISOString();
  await startsOf(ctx.as()).updateOne(
    { _id: ID },
    { $setOnInsert: { before: true, done: at, at, ...more } },
    { upsert: true },
  );
}
