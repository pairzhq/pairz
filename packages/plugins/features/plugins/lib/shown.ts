/**
 * A plugin as screens show it (`plugin.list`, `plugin.get`), in plain data:
 * what it adds, what it reaches and what it charges, from what it says of
 * itself; and where it stands in the place, from its install record. What a
 * price costs the business is never among it.
 */
import type { Context } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { ALL, ORG, seenIn, spacesOn } from "pairz/features/spaces/contract";
import type { Install, Listed, Shown } from "../contract.ts";
import { idsOf } from "./ids.ts";
import { problemsOf, startOf } from "./install.ts";
import { KINDS } from "./kinds.ts";
import { changes, notThere, offeredTo, pluginsOf } from "./offered.ts";
import { brought } from "./outside/imports.ts";
import type { Plugin } from "./plugin.ts";
import { installAt, installId, installsIn } from "./record.ts";
import { editedOf } from "./remove.ts";
import { chargesOf, toolsUsed } from "./terms.ts";
import { behind, updateOf } from "./update.ts";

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
  ...(plugin.outside ? { outside: installId(plugin.manifest.name, [space]) } : {}),
});

const standing = (record?: Install | null) =>
  record
    ? { state: "installed" as const, in: record.in, version: record.version }
    : { state: "offered" as const };

/** A row of a list, of a plugin as the app offers it; or as its record says it, once it doesn't. */
async function rowOf(
  plugin: Plugin | undefined,
  space: string,
  record?: Install,
): Promise<Listed> {
  if (plugin) {
    return {
      ...head(plugin, space),
      ...standing(record),
      adds: Object.fromEntries(countOf(plugin)),
      charges: chargesOf(plugin.manifest).length > 0,
      ...(record && await behind(plugin, record) ? { newer: true } : {}),
    };
  }
  const { plugin: name, title, parts } = record!;
  return {
    plugin: name,
    title,
    ...standing(record),
    version: record!.version,
    adds: Object.fromEntries(
      Object.entries(parts).map(([kind, its]) => [kind, Object.keys(its).length]),
    ),
    charges: false,
  };
}

/** The plugins that may be installed somewhere: in `*`, for whichever spaces someone says. */
const offeredIn = async (ctx: Context, space: string): Promise<Plugin[]> =>
  space === ORG ? pluginsOf(ctx) : [...pluginsOf(ctx, "space"), ...await brought(ctx, space)];

/**
 * The plugins of a place: those installed there, and those the app offers that aren't. In the org
 * (`*`), every install its reader sees, and what could be for more spaces than have it.
 */
export async function listed(ctx: Context, place: string): Promise<Listed[]> {
  const records = await installsIn(ctx, { in: seenIn(place) });
  const here = await Promise.all(records.map(async (record) =>
    await rowOf(
      await offeredTo(ctx, record.plugin, record.in),
      place === ORG ? record.in[0] : place,
      record,
    )
  ));
  const has = (name: string) =>
    records.some((one) => one.plugin === name && (place !== ORG || one.in.includes(ALL)));
  const others = await Promise.all(
    (await offeredIn(ctx, place)).filter(({ manifest }) => !has(manifest.name))
      .map((plugin) => rowOf(plugin, place)),
  );
  return [...here, ...others].sort((a, b) =>
    a.title.localeCompare(b.title) || Number(!a.in) - Number(!b.in)
  );
}

/** One plugin whole: as it stands in a space, or, in `*`, for all of them. */
export async function shown(ctx: Context, name: string, space: string): Promise<Shown> {
  const record = await installAt(ctx, name, space) ?? undefined;
  const plugin = record
    ? await offeredTo(ctx, name, record.in)
    : (await offeredIn(ctx, space)).find(({ manifest }) => manifest.name === name);
  const manage = await changes(ctx, record?.in ?? [space]);
  const edited = manage && record ? await editedOf(ctx, record) : [];
  const taken = space === ORG && !record
    ? (await installsIn(ctx, { plugin: name })).flatMap((one) => spacesOn(one.in))
    : [];
  const its = {
    ...(taken.length ? { taken } : {}),
    ...(record ? { install: record._id } : {}),
    manage,
    edited,
  };
  if (!plugin) {
    if (!record) throw notThere(`No plugin called "${name}" here.`);
    const { adds: _, charges: __, ...row } = await rowOf(undefined, space, record);
    return {
      ...row,
      ...its,
      offered: false,
      where: [],
      adds: { skills: [], agents: [], workflows: [], routines: [] },
      reaches: { integrations: [], tools: [], agents: [] },
      charges: [],
      problems: [],
      offers: [],
    };
  }
  const { manifest, agents, skills } = plugin;
  const there = record?.parts ?? {};
  const id = (
    kind: "skills" | "agents" | "workflows" | "routines" | "integrations",
    key: string,
  ) => {
    const made = there[kind]?.[key];
    return made === undefined ? {} : { id: made };
  };
  const own = (manifest.agents ?? []).filter((key) => Object.hasOwn(agents, key));
  const known = agentsOf(ctx);
  const { answers } = manifest;
  const answering = answers === undefined
    ? undefined
    : there.agents?.[answers] ?? there.uses?.[answers];
  const start = record && await startOf(ctx, plugin, record);
  const nameOf = (agent: string) => known[agent]?.name ?? agent[0].toUpperCase() + agent.slice(1);
  return {
    ...head(plugin, space),
    ...standing(record),
    ...its,
    offered: true,
    where: manifest.where,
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
      workflows: (manifest.workflows ?? []).map(({ key, name, columns, fields = [] }) => {
        const names = fields.map((field) => field.name);
        const ids = idsOf(names, "field");
        return {
          name,
          columns,
          fields: names.map((name, i) => ({ id: ids[i], name })),
          ...id("workflows", key),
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
    ...(manage && record ? await updateOf(ctx, plugin, record) : { offers: [] }),
    problems: manage && (!record || await behind(plugin, record))
      ? (await problemsOf(ctx, plugin)).map(({ at, message }) => `${at}: ${message}`)
      : [],
    ...(start ? { start } : {}),
    ...(answers !== undefined && answering
      ? { answers: { id: answering, name: agents[answers]?.name ?? nameOf(answers) } }
      : {}),
    ...(record?.installed ? { installed: record.installed } : {}),
  };
}
