/**
 * What an org started with, as a person reads it when they're welcomed
 * (`plugin.started`): each plugin of the whole org's, and the one it started
 * with in a space they read, with who came with it and what to do first; and
 * the others they could add where they are.
 */
import type { Context } from "pairz";
import type { Team } from "pairz/features/chat/contract";
import { broughtTo, may, ORG } from "pairz/features/spaces/contract";
import type { Install, Started } from "../contract.ts";
import { startOf } from "./install.ts";
import { changes, pluginsOf } from "./offered.ts";
import { installsIn } from "./record.ts";
import { headOf, listed } from "./shown.ts";
import { startsOf } from "./start.ts";

/** The agents a plugin brought, by their ids. */
const broughtBy = ({ team, parts }: Install): string[] => [
  ...(team ?? Object.values(parts.uses ?? {})),
  ...Object.values(parts.agents ?? {}),
];

export async function started(ctx: Context, space?: string): Promise<Started> {
  const system = ctx.as();
  const began = await startsOf(system).findOne({ _id: "org" });
  const there = began?.space && await may(ctx, "read", began.space) ? began.space : undefined;
  // The one it started with where they are, first: it's what they came for.
  const records = [
    ...(there ? await installsIn(system, { space: there, plugin: began!.plugin }) : []),
    ...await installsIn(system, { space: ORG }, { sort: { at: 1 } }),
  ].filter((one) => !one.under);
  const off = (await broughtTo(system.db, ctx)).flatMap((one) => one.off ? [one.agent] : []);
  const names = [...new Set(records.flatMap(broughtBy))];
  const { agents } = await ctx.db.collection("thread").query<Team>("agents", { names });
  const plugins: Started["plugins"] = await Promise.all(records.map(async (record) => {
    const plugin = pluginsOf(ctx).find((one) => one.manifest.name === record.plugin);
    const start = plugin && await startOf(ctx, plugin, record);
    return {
      plugin: record.plugin,
      title: record.title,
      ...(plugin ? headOf(plugin) : {}),
      ...(began?.plugin === record.plugin && began.partner ? { from: began.partner } : {}),
      agents: broughtBy(record).filter((id) => agents[id] && !off.includes(id)).map((id) => {
        const { name = id[0].toUpperCase() + id.slice(1), icon, description } = agents[id];
        return { id, name, ...(icon ? { icon } : {}), ...(description ? { description } : {}) };
      }),
      ...(start ? { start } : {}),
    };
  }));
  const others = space !== undefined && await changes(ctx, space) ? await listed(ctx, space) : [];
  return {
    plugins,
    others: others.filter(({ plugin, state }) =>
      state === "offered" && !plugins.some((one) => one.plugin === plugin)
    ).map(({ plugin, title, description, icon }) => ({
      plugin,
      title,
      ...(description ? { description } : {}),
      ...(icon ? { icon } : {}),
    })),
  };
}
