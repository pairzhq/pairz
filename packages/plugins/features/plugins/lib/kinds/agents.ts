/**
 * Agents (`agent.create`), working in the spaces the install is for. Each is
 * called by a name of its own: `checker-2` where the org had a Checker.
 */
import type { PluginAgent } from "../plugin.ts";
import { filled } from "../names.ts";
import { only, type Part, type PartKind, type Place } from "./kind.ts";

type Its = Part & { said: PluginAgent };

const input = ({ said }: Its, { called, plugin, apps }: Place) => ({
  ...filled({ ...said }, called),
  ...(plugin.outside ? { integrations: apps } : {}),
});

/** As it's made: one from outside says so then, for good. */
const made = (part: Its, place: Place) => ({
  ...input(part, place),
  ...(place.plugin.outside ? { outside: true } : {}),
  in: place.in,
});

/** As its file says it now: what an earlier version said and this one doesn't is cleared. */
const whole = (part: Its, place: Place) => ({
  description: "",
  icon: "",
  effort: "",
  like: "",
  tools: [],
  ...input(part, place),
});

export const agents: PartKind<Its> = {
  kind: "agents",
  of: "agent",
  on: (app) => !!app.actions["agent.create"],
  parts: ({ manifest, agents, outside }) => {
    // Which integrations one from outside has is part of what's said of it: another, and it's
    // written again.
    const its = outside
      ? { integrations: (manifest.integrations ?? []).map(({ name }) => name) }
      : {};
    return (manifest.agents ?? []).flatMap((key) =>
      Object.hasOwn(agents, key)
        ? [{
          key,
          title: agents[key].name || key,
          at: `agents/${key}.md`,
          said: { ...agents[key], ...its },
        }]
        : []
    );
  },
  action: "agent.create",
  input: made,
  check({ said }, _place, app, tell) {
    for (const tool of said.tools ?? []) {
      if (!app.tools.includes(tool)) tell("", `this app has no tool "${tool}"`);
    }
  },
  authored: true,
  create: async (ctx, part, place) => ({
    id: (await ctx.call<{ agent: string }>("agent.create", made(part, place))).agent,
  }),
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
      "integrations",
    ]),
  would: whole,
  update: (ctx, id, part, place) => ctx.call("agent.update", { ...whole(part, place), agent: id }),
  remove: (ctx, id) => ctx.call("agent.delete", { agent: id }),
};
