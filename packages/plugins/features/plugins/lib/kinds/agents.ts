/**
 * Agents (`agent.create`), made in the space and working there; those of a
 * plugin of the whole org's, the org's own, working in every space. Each is
 * called by a name of its own: `checker-2` where the org had a Checker.
 */
import { joinEverywhere, ORG } from "pairz/features/spaces/contract";
import type { PluginAgent } from "../plugin.ts";
import { filled } from "../names.ts";
import { madeSince, only, type Part, type PartKind, type Place } from "./kind.ts";
import { seat } from "./uses.ts";

type Its = Part & { said: PluginAgent };

const input = ({ said }: Its, { names, plugin, apps }: Place) => ({
  ...filled({ ...said }, names),
  ...(plugin.outside ? { integrations: apps } : {}),
});

/** As it's made: one from outside says so then, for good. */
const made = (part: Its, place: Place) => ({
  ...input(part, place),
  ...(place.plugin.outside ? { outside: true } : {}),
  in: place.space,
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
  org: true,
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
  stray: (ctx, { space }, tried) => madeSince(ctx, "agent", space, tried),
  async create(ctx, part, place, tried) {
    // One from outside is only ever made so: one someone made by hand meanwhile isn't it.
    const from = place.plugin.outside ? { outside: true } : {};
    const id = tried && await madeSince(ctx, "agent", place.space, tried, from) ||
      (await ctx.call<{ agent: string }>("agent.create", made(part, place))).agent;
    // The org's joins every space as it's made; one an attempt left may not have, in all.
    if (place.space === ORG) await joinEverywhere(ctx, id);
    else await seat(ctx, place.space, id);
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
      "integrations",
    ]),
  would: whole,
  update: (ctx, id, part, place) => ctx.call("agent.update", { ...whole(part, place), agent: id }),
  remove: (ctx, id) => ctx.call("agent.delete", { agent: id }),
};
