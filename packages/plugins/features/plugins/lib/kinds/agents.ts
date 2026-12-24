/**
 * Agents (`agent.create`), made in the space and working there. Each is
 * called by a name of its own: `checker-2` where the org had a Checker.
 */
import type { PluginAgent } from "../plugin.ts";
import { filled } from "../names.ts";
import { madeSince, only, type Part, type PartKind, type Place } from "./kind.ts";
import { seat } from "./uses.ts";

type Its = Part & { said: PluginAgent };

const input = ({ said }: Its, { names }: Place) => filled({ ...said }, names);

export const agents: PartKind<Its> = {
  kind: "agents",
  on: (app) => !!app.actions["agent.create"],
  parts: ({ manifest, agents }) =>
    (manifest.agents ?? []).flatMap((key) =>
      Object.hasOwn(agents, key)
        ? [{ key, title: agents[key].name || key, at: `agents/${key}.md`, said: agents[key] }]
        : []
    ),
  action: "agent.create",
  input: (part, place) => ({ ...input(part, place), in: place.space }),
  check({ said }, _place, app, tell) {
    for (const tool of said.tools ?? []) {
      if (!app.tools.includes(tool)) tell("", `this app has no tool "${tool}"`);
    }
  },
  holds: ({ said }) => said,
  async create(ctx, part, place, tried) {
    const id = tried && await madeSince(ctx, "agent", place, part.said.name, tried) ||
      (await ctx.call<{ agent: string }>("agent.create", {
        ...input(part, place),
        in: place.space,
      })).agent;
    await seat(ctx, place.space, id);
    return { id };
  },
  read: async (ctx, id) =>
    only(await ctx.db.collection<PluginAgent>("agent").findOne({ _id: id }), [
      "name",
      "description",
      "instructions",
      "tools",
      "icon",
      "model",
      "effort",
      "like",
    ]),
  update: (ctx, id, part, place) =>
    ctx.call("agent.update", { ...input(part, place), agent: id }),
  remove: (ctx, id) => ctx.call("agent.delete", { agent: id }),
};
