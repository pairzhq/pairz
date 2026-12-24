/**
 * A plugin as screens show it (`plugin.list`, `plugin.get`), in plain data:
 * what it adds, what it reaches and what it charges, from what it says of
 * itself; and where it stands in the space, from its install record. What a
 * price costs the business is never among it.
 */
import type { Context } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { may, ORG } from "pairz/features/spaces/contract";
import type { Install, Listed, Shown, State } from "../contract.ts";
import { idsOf } from "./ids.ts";
import { problemsOf, startOf } from "./install.ts";
import { KINDS } from "./kinds.ts";
import { notThere, pluginsIn } from "./offered.ts";
import { inSpaces, spacesOf } from "./org.ts";
import { brought } from "./outside/imports.ts";
import type { Plugin } from "./plugin.ts";
import { digestOf, installId, installsOf } from "./record.ts";
import { editedOf } from "./remove.ts";
import { partsOf } from "./settle.ts";
import { chargesOf, toolsUsed } from "./terms.ts";
import { updateOf } from "./update.ts";

const countOf = (plugin: Plugin) =>
  KINDS.map((kind) => [kind.kind, kind.parts(plugin).length] as const).filter(([, n]) => n);

/** What a plugin says of itself. */
export const headOf = ({ manifest }: Plugin) => ({
  title: manifest.title ?? manifest.name,
  ...(manifest.description ? { description: manifest.description } : {}),
  ...(manifest.icon ? { icon: manifest.icon } : {}),
  ...(manifest.maker ? { maker: manifest.maker } : {}),
});

const head = (plugin: Plugin, space: string) => ({
  plugin: plugin.manifest.name,
  version: plugin.manifest.version,
  ...headOf(plugin),
  ...(plugin.outside ? { outside: installId(plugin.manifest.name, space) } : {}),
});

/** A plugin where someone looks: its record there, and the whole org's, which everyone may know. */
type Here = { own?: Install; org?: Install };

/** Where each plugin stands in a space, or in the whole org (`*`), by name. */
async function standingIn(ctx: Context, space: string): Promise<Map<string, Here>> {
  const own = await installsOf(ctx).find({ space }) as Install[];
  const org = space === ORG ? own : await installsOf(ctx.as()).find({ space: ORG }) as Install[];
  const all = new Map<string, Here>();
  const keep = (records: Install[], as: keyof Here) => {
    for (const record of records.filter((one) => one.state !== "removed")) {
      all.set(record.plugin, { ...all.get(record.plugin), [as]: record });
    }
  };
  keep(own, "own");
  keep(org, "org");
  return all;
}

/**
 * The record that says how a plugin stands: the place's own, else the whole
 * org's, unless the space has parts of its own to turn on.
 */
const sayingSo = (plugin: Plugin | undefined, { own, org }: Here = {}): Install | undefined =>
  own ?? (plugin && inSpaces(plugin) ? undefined : org);

const standing = (record: Install | undefined, { org }: Here = {}) => ({
  state: (record?.state ?? "offered") as State,
  ...(record ? { version: record.version } : {}),
  ...(org && (!record || record === org || record.under) ? { everywhere: true as const } : {}),
});

/** Whether another version is this place's to have: a space has the whole org's once the org does. */
const newerHere = async (plugin: Plugin, record: Install, { org }: Here = {}) => {
  const digest = await digestOf(plugin);
  return record.digest !== digest && (!record.under || org?.digest === digest);
};

const installed = (record?: Install) => record?.state === "installed" ? record : undefined;

/** How many parts are there. */
export const madeOf = (record?: Pick<Install, "parts"> | null): number =>
  Object.values(record?.parts ?? {}).reduce((sum, parts) => sum + Object.keys(parts).length, 0);

/** The plugins of a space: those the app offers, and any installed that it no longer does. */
export async function listed(ctx: Context, space: string): Promise<Listed[]> {
  const here = await standingIn(ctx, space);
  const orgs = [...here].flatMap(([name, { org }]) => org ? [name] : []);
  const all = await Promise.all(
    [...pluginsIn(ctx, space, orgs), ...await brought(ctx, space)].map(
      async (plugin): Promise<Listed> => {
        const its = here.get(plugin.manifest.name);
        const record = sayingSo(plugin, its);
        const newer = its?.own && installed(record) && await newerHere(plugin, record!, its);
        return {
          ...head(plugin, space),
          ...standing(record, its),
          adds: Object.fromEntries(countOf(plugin)),
          charges: chargesOf(plugin.manifest).length > 0,
          ...(newer ? { newer: true } : {}),
        };
      },
    ),
  );
  const gone = [...here].flatMap(([name, its]): Listed[] => {
    const record = sayingSo(undefined, its);
    if (!record || all.some(({ plugin }) => plugin === name)) return [];
    return [{
      plugin: name,
      title: record.title,
      ...standing(record, its),
      version: record.version,
      adds: Object.fromEntries(
        Object.entries(record.parts).map(([kind, parts]) => [kind, Object.keys(parts).length]),
      ),
      charges: false,
    }];
  });
  return [...all, ...gone].sort((a, b) => a.title.localeCompare(b.title));
}

/** The spaces one of the whole org's is on in, by name. */
async function namesIn(ctx: Context, record: Install): Promise<string[]> {
  const spaces = (await spacesOf(ctx, record._id)).map((one) => one.space);
  const found = await ctx.db.collection<{ name: string }>("space").find({ _id: { $in: spaces } });
  return found.map((space) => space.name).sort((a, b) => a.localeCompare(b));
}

/** One plugin whole, in a space. */
export async function shown(ctx: Context, name: string, space: string): Promise<Shown> {
  const here = (await standingIn(ctx, space)).get(name);
  const plugin = pluginsIn(ctx, space, here?.org ? [name] : [])
    .find(({ manifest }) => manifest.name === name) ?? (await brought(ctx, space, name))[0];
  const record = sayingSo(plugin, here);
  // Of the whole org's, a space changes only what's its own.
  const manage = (!record || record === here?.own) && await may(ctx, "manage", space) &&
    await may(ctx, "write", space);
  const made = madeOf(record);
  const newer = !!plugin && !!installed(record) && await newerHere(plugin, record!, here);
  const edited = manage && installed(record) ? await editedOf(ctx, record!) : [];
  const spaces = manage && record?.scope === "org" ? { spaces: await namesIn(ctx, record) } : {};
  if (!plugin) {
    if (!record) throw notThere(`No plugin called "${name}" here.`);
    const [one] = (await listed(ctx, space)).filter((each) => each.plugin === name);
    const { adds: _, charges: __, newer: ___, ...rest } = one;
    return {
      ...rest,
      manage,
      offered: false,
      adds: { skills: [], agents: [], boards: [], routines: [] },
      reaches: { integrations: [], tools: [], agents: [] },
      charges: [],
      parts: made,
      made,
      problems: [],
      offers: [],
      edited,
      ...spaces,
      ...(record.problem ? { problem: record.problem } : {}),
    };
  }
  const { manifest, agents, skills } = plugin;
  const there = { ...record?.parts, ...here?.org?.parts };
  const id = (kind: "skills" | "agents" | "boards" | "routines" | "integrations", key: string) => {
    const made = there[kind]?.[key];
    return made === undefined ? {} : { id: made };
  };
  const own = (manifest.agents ?? []).filter((key) => Object.hasOwn(agents, key));
  const known = agentsOf(ctx);
  const where = record ?? { scope: space === ORG ? "org" : "space", under: here?.org?._id };
  const parts = partsOf(plugin, where).length;
  const { answers } = manifest;
  const answering = answers === undefined
    ? undefined
    : there.agents?.[answers] ?? there.uses?.[answers];
  const start = record?.state === "installed" ? await startOf(ctx, plugin, record) : undefined;
  const nameOf = (agent: string) => known[agent]?.name ?? agent[0].toUpperCase() + agent.slice(1);
  return {
    ...head(plugin, space),
    ...standing(record, here),
    manage,
    offered: true,
    adds: {
      skills: (manifest.skills ?? []).filter((key) => Object.hasOwn(skills, key)).map((key) => ({
        name: key,
        description: skills[key].description,
        ...id("skills", key),
      })),
      agents: own.map((key) => ({
        name: agents[key].name || key,
        ...(agents[key].description ? { description: agents[key].description } : {}),
        ...(agents[key].icon ? { icon: agents[key].icon } : {}),
        tools: agents[key].tools ?? [],
        ...id("agents", key),
      })),
      boards: (manifest.boards ?? []).map(({ key, name, columns, fields = [] }) => {
        const names = fields.map((field) => field.name);
        const ids = idsOf(names, "field");
        return {
          name,
          columns,
          fields: names.map((name, i) => ({ id: ids[i], name })),
          ...id("boards", key),
        };
      }),
      routines: KINDS.find((kind) => kind.kind === "routines")!.parts(plugin)
        .map(({ key, title }) => ({ name: title, ...id("routines", key) })),
    },
    reaches: {
      integrations: (manifest.integrations ?? []).map(({ name, url, tools }) => ({
        name,
        url,
        tools,
        ...id("integrations", name),
      })),
      tools: toolsUsed(plugin),
      agents: (manifest.uses ?? []).map(nameOf),
    },
    charges: chargesOf(manifest),
    parts,
    made,
    ...(manage && installed(record) && (newer || record!.digest === await digestOf(plugin))
      ? await updateOf(ctx, plugin, record!)
      : { offers: [] }),
    edited,
    ...spaces,
    problems: manage && (!installed(record) || newer)
      ? (await problemsOf(ctx, plugin)).map(({ at, message }) => `${at}: ${message}`)
      : [],
    ...(record?.problem ? { problem: record.problem } : {}),
    ...(start ? { start } : {}),
    ...(answers !== undefined && answering
      ? { answers: { id: answering, name: agents[answers]?.name ?? nameOf(answers) } }
      : {}),
    ...(record?.installed ? { installed: record.installed } : {}),
  };
}
