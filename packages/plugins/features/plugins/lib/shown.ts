/**
 * A plugin as screens show it (`plugin.list`, `plugin.get`), in plain data:
 * what it adds, what it reaches and what it charges, from what it says of
 * itself; and where it stands in the space, from its install record. What a
 * price costs the business is never among it.
 */
import type { Context } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { may, ORG } from "pairz/features/spaces/contract";
import type { Charge, Install, Listed, Shown } from "../contract.ts";
import { fieldsOf } from "./formula.ts";
import { idsOf } from "./ids.ts";
import { problemsOf, startOf } from "./install.ts";
import { KINDS } from "./kinds.ts";
import type { Manifest } from "./manifest.ts";
import { notThere, pluginsOf } from "./offered.ts";
import type { Plugin } from "./plugin.ts";

const partsOf = (plugin: Plugin) =>
  KINDS.map((kind) => [kind.kind, kind.parts(plugin).length] as const).filter(([, n]) => n);

/** What a plugin says of itself. */
export const headOf = ({ manifest }: Plugin) => ({
  title: manifest.title ?? manifest.name,
  ...(manifest.description ? { description: manifest.description } : {}),
  ...(manifest.icon ? { icon: manifest.icon } : {}),
  ...(manifest.maker ? { maker: manifest.maker } : {}),
});

const head = (plugin: Plugin) => ({
  plugin: plugin.manifest.name,
  version: plugin.manifest.version,
  ...headOf(plugin),
});

/** Of an install record, what stands over what the plugin says now. */
const standing = (record?: Install | null) => ({
  state: record?.state ?? "offered" as const,
  ...(record ? { version: record.version } : {}),
  ...(record?.space === ORG ? { everywhere: true as const } : {}),
});

/** A space's install records, and the whole org's, which everyone there has: its own first. */
const recordsIn = async (ctx: Context, space: string): Promise<Install[]> => [
  ...await ctx.db.collection<Install>("pluginInstall").find({ space }),
  ...await ctx.as().db.collection<Install>("pluginInstall").find({ space: ORG }),
];

/** What it takes from the credits. A rule that sets only a cost charges nobody. */
const chargesOf = ({ prices = [] }: Manifest): Charge[] =>
  prices.filter((rule) => rule.price !== undefined).map((rule) => ({
    name: rule.name,
    title: rule.title ?? rule.name,
    ...(fieldsOf(rule.price).some((field) => /^\$(cost|use\.cost)$/.test(field))
      ? {}
      : { price: rule.price }),
    ...(rule.max !== undefined ? { max: rule.max } : {}),
    per: rule.use ? "use" : rule.once ? "once" : "event",
  }));

/** How many parts are there. */
export const madeOf = (record?: Pick<Install, "parts"> | null): number =>
  Object.values(record?.parts ?? {}).reduce((sum, parts) => sum + Object.keys(parts).length, 0);

/** The plugins of a space: those the app offers, and any installed that it no longer does. */
export async function listed(ctx: Context, space: string): Promise<Listed[]> {
  const records = (await recordsIn(ctx, space))
    .filter((one, i, all) => all.findIndex(({ plugin }) => plugin === one.plugin) === i);
  const all = pluginsOf(ctx).map((plugin): Listed => ({
    ...head(plugin),
    ...standing(records.find((one) => one.plugin === plugin.manifest.name)),
    adds: Object.fromEntries(partsOf(plugin)),
    charges: chargesOf(plugin.manifest).length > 0,
  }));
  const gone = records.filter((one) => !all.some(({ plugin }) => plugin === one.plugin))
    .map((one): Listed => ({
      plugin: one.plugin,
      title: one.title,
      ...standing(one),
      version: one.version,
      adds: Object.fromEntries(
        Object.entries(one.parts).map(([kind, parts]) => [kind, Object.keys(parts).length]),
      ),
      charges: false,
    }));
  return [...all, ...gone].sort((a, b) => a.title.localeCompare(b.title));
}

/** One plugin whole, in a space. */
export async function shown(ctx: Context, name: string, space: string): Promise<Shown> {
  const record = (await recordsIn(ctx, space)).find(({ plugin }) => plugin === name);
  const made = madeOf(record);
  // The whole org's isn't the space's to change.
  const manage = record?.space !== ORG && await may(ctx, "manage", space) &&
    await may(ctx, "write", space);
  const plugin = pluginsOf(ctx).find(({ manifest }) => manifest.name === name);
  if (!plugin) {
    if (!record) throw notThere(`No plugin called "${name}" here.`);
    const [one] = (await listed(ctx, space)).filter((each) => each.plugin === name);
    const { adds: _, charges: __, ...rest } = one;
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
    };
  }
  const { manifest, agents, skills } = plugin;
  const id = (kind: "skills" | "agents" | "boards" | "routines" | "integrations", key: string) => {
    const made = record?.parts[kind]?.[key];
    return made === undefined ? {} : { id: made };
  };
  const own = (manifest.agents ?? []).filter((key) => Object.hasOwn(agents, key));
  const known = agentsOf(ctx);
  const parts = partsOf(plugin).reduce((sum, [, n]) => sum + n, 0);
  const { answers } = manifest;
  const answering = answers === undefined
    ? undefined
    : record?.parts.agents?.[answers] ?? record?.parts.uses?.[answers];
  const start = record?.state === "installed" ? await startOf(ctx, plugin, record) : undefined;
  const nameOf = (agent: string) => known[agent]?.name ?? agent[0].toUpperCase() + agent.slice(1);
  return {
    ...head(plugin),
    ...standing(record),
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
      tools: [
        ...new Set([
          ...own.flatMap((key) => agents[key].tools ?? []),
          ...(manifest.routines ?? []).flatMap(({ tool }) => tool ? [tool.name] : []),
        ]),
      ].sort(),
      agents: (manifest.uses ?? []).map(nameOf),
    },
    charges: chargesOf(manifest),
    parts,
    made,
    problems: manage && record?.state !== "installed"
      ? (await problemsOf(ctx, plugin, space)).map(({ at, message }) => `${at}: ${message}`)
      : [],
    ...(record?.problem ? { problem: record.problem } : {}),
    ...(start ? { start } : {}),
    ...(answers !== undefined && answering
      ? { answers: { id: answering, name: agents[answers]?.name ?? nameOf(answers) } }
      : {}),
    ...(record?.installed ? { installed: record.installed } : {}),
  };
}
