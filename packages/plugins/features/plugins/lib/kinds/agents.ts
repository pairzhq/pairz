/**
 * Agents (`agent.create`), made in the space and working there; those of a
 * plugin of the whole org's, the org's own, working in every space. Each is
 * called by a name of its own: `checker-2` where the org had a Checker.
 */
import { ORG } from "pairz/features/spaces/contract";
import type { PluginAgent } from "../plugin.ts";
import { filled } from "../names.ts";
import { madeSince, only, type Part, type PartKind, type Place } from "./kind.ts";
import { joinAll, seat } from "./uses.ts";

type Its = Part & { said: PluginAgent };

const input = ({ said }: Its, { names }: Place) => filled({ ...said }, names);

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
  authored: true,
  stray: (ctx, { space }, tried) => madeSince(ctx, "agent", space, tried),
  async create(ctx, part, place, tried) {
    const id = tried && await madeSince(ctx, "agent", place.space, tried) ||
      (await ctx.call<{ agent: string }>("agent.create", {
        ...input(part, place),
        in: place.space,
      })).agent;
    if (place.space === ORG) await joinAll(ctx, place.install, id);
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
    ]),
  would: whole,
  update: (ctx, id, part, place) => ctx.call("agent.update", { ...whole(part, place), agent: id }),
  remove: (ctx, id) => ctx.call("agent.delete", { agent: id }),
};
