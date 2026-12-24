/**
 * What a new org starts with, installed by itself the first time it opens:
 * the plugin of the partner whose link brought it, when the app offers it and
 * that version is approved for them, else the app's (`pluginDefaults.org`),
 * else none. As the system, when nobody's waiting: a timer that runs once
 * (`plugin.start`) as the org's runtime first opens, before anyone's page.
 *
 * It's chosen once and kept (collections/pluginStart.ts), then installed as
 * any plugin is, so one cut short goes on with the same one: the timer tries
 * again, and again each time the org opens until it's done.
 *
 * **For the whole org, or in a space.** One that can be the whole org's is,
 * and it's turned on in the first space too, when it has a board or routines.
 * One that's only a space's goes in the first space someone makes (their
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
import { type Context, isPublic } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Install, PluginDefaults } from "../contract.ts";
import type { Start } from "../collections/pluginStart.ts";
import { install, problemsOf } from "./install.ts";
import { pluginsOf } from "./offered.ts";
import { inSpaces } from "./org.ts";
import type { Plugin } from "./plugin.ts";
import { installId, installsOf } from "./record.ts";

const ID = "org";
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

/** Installs what the org starts with, or goes on with it; nothing once it's done. */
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

/** Installs one for the whole org, unless they took it away while the rest was still to come. */
async function everywhere(system: Context, plugin: Plugin): Promise<void> {
  const had = await installsOf(system).findOne({ _id: installId(plugin.manifest.name, ORG) });
  if (had?.state !== "removed") await install(system, plugin, ORG);
}

/** Whether it's installed now; not yet, while there's no space for one that needs it. */
async function installed(system: Context, chose: Start, plugin: Plugin): Promise<boolean> {
  if (chose.scope === "org") {
    await everywhere(system, plugin);
    // What each space has of its own goes in the first one there is.
    if (!inSpaces(plugin)) return true;
  }
  const place = await placeOf(system, chose);
  if (!place) return false;
  const person = system.as({ kind: "person", id: place.person, in: place.space });
  // On from the start: nobody is there to turn its routines on, and a plugin that waits does nothing.
  await install(person, plugin, place.space, { answers: true, running: true });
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
