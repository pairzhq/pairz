/**
 * What an org started with, as a person reads it when they're welcomed
 * (`plugin.started`): each plugin of the whole org's, and the one it started
 * with in a space they read, with who came with it and what to do first; and
 * the others they could add where they are.
 */
import type { Context } from "pairz";
import type { Team } from "pairz/features/chat/contract";
import { may, ORG } from "pairz/features/spaces/contract";
import type { Install, Started } from "../contract.ts";
import { startOf } from "./install.ts";
import { pluginsOf } from "./offered.ts";
import { headOf, listed } from "./shown.ts";
import { startsOf } from "./start.ts";

/** The agents a plugin brought, by their ids, but those the org took off. */
const broughtBy = ({ team, parts }: Install): string[] => [
  ...(team?.filter((one) => !one.off).map((one) => one.agent) ?? Object.values(parts.uses ?? {})),
  ...Object.values(parts.agents ?? {}),
];

export async function started(ctx: Context, space?: string): Promise<Started> {
  const system = ctx.as();
  const installs = system.db.collection<Install>("pluginInstall");
  const began = await startsOf(system).findOne({ _id: "org" });
  const there = began?.space && await may(ctx, "read", began.space) ? began.space : undefined;
  // The one it started with where they are, first: it's what they came for.
  const records = [
    ...(there ? await installs.find({ space: there, plugin: began!.plugin }) : []),
    ...await installs.find({ space: ORG }, { sort: { at: 1 } }),
  ].filter((one) => one.state !== "removed" && !one.under) as Install[];
  const names = [...new Set(records.flatMap(broughtBy))];
  const { agents } = await ctx.db.collection("thread").query<Team>("agents", { names });
  const plugins = await Promise.all(records.map(async (record) => {
    const plugin = pluginsOf(ctx).find((one) => one.manifest.name === record.plugin);
    const start = plugin && record.state === "installed" && await startOf(ctx, plugin, record);
    return {
      plugin: record.plugin,
      title: record.title,
      ...(plugin ? headOf(plugin) : {}),
      ...(began?.plugin === record.plugin && began.partner ? { from: began.partner } : {}),
      state: record.state,
      agents: broughtBy(record).filter((id) => agents[id]).map((id) => {
        const { name = id[0].toUpperCase() + id.slice(1), icon, description } = agents[id];
        return { id, name, ...(icon ? { icon } : {}), ...(description ? { description } : {}) };
      }),
      ...(start ? { start } : {}),
    };
  }));
  const manage = space !== undefined && await may(ctx, "manage", space) &&
    await may(ctx, "write", space);
  const others = manage ? await listed(ctx, space) : [];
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
