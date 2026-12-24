/**
 * Agents the app has already (`uses`), which join the space if they don't
 * work there (`member.set`); installed for the whole org, every space.
 */
import {
  joinEverywhere,
  joinSpace,
  leaveEverywhere,
  ORG,
  seatsOf,
} from "pairz/features/spaces/contract";
import type { Install } from "../../contract.ts";
import { agentsOf } from "pairz/features/chat/contract";
import type { Context } from "pairz";
import type { Part, PartKind } from "./kind.ts";

const seated = async (ctx: Context, space: string, agent: string) =>
  !!await ctx.db.collection("member").findOne({ space, member: `agent:${agent}` });

/** An agent's place in a space, and it given one where it has none. */
export const seat = async (ctx: Context, space: string, agent: string): Promise<void> => {
  if (!await seated(ctx, space, agent)) await joinSpace(ctx, space, agent);
};

/** The spaces where a plugin of their own uses the agent. */
const usedIn = async (ctx: Context, agent: string): Promise<string[]> =>
  (await ctx.db.collection<Install>("pluginInstall").find({ scope: "space" }) as Install[])
    .filter(({ state, parts }) =>
      state !== "removed" && Object.values(parts.uses ?? {}).includes(agent)
    ).map(({ space }) => space);

/** Whether the org took the agent off its team since the plugin brought it. */
const takenOff = async (ctx: Context, install: string, agent: string) => {
  const record = await ctx.db.collection<Install>("pluginInstall").findOne({ _id: install });
  return !!record?.team?.some((one) => one.agent === agent && one.off);
};

export const uses: PartKind<Part> = {
  kind: "uses",
  org: true,
  on: (app) => !!app.actions["member.set"],
  parts: ({ manifest }) =>
    (manifest.uses ?? []).map((name, i) => ({
      key: name,
      title: name,
      at: `plugin.json: uses[${i}]`,
      said: name,
    })),
  check({ key }, { plugin }, app, tell) {
    if (!app.agents.includes(key)) tell("", `this app has no agent "${key}"`);
    else if (Object.hasOwn(plugin.agents, key)) {
      tell("", `"${key}" is one of the plugin's own agents too: call that one otherwise`);
    }
  },
  there: async (ctx, { key }, { space }) => {
    const seats = await seatsOf(ctx, key);
    return space === ORG ? seats : seats.filter((one) => one === space);
  },
  stray: async (ctx, { space, key }) =>
    space === ORG || await seated(ctx, space, key) ? key : undefined,
  async create(ctx, { key }, { space, install, there }) {
    if (space !== ORG) await seat(ctx, space, key);
    else if (!await takenOff(ctx, install, key)) await joinEverywhere(ctx, key);
    return {
      id: key,
      ...(there.length ? { found: space === ORG ? there : true as const } : {}),
    };
  },
  // What it is is the app's to change, not the space's: here, or not. Whether the org has it on its
  // team is said by itself.
  read: async (ctx, id, space) =>
    space === ORG || await seated(ctx, space, id) ? { agent: id } : undefined,
  would: ({ key }) => ({ agent: key }),
  async remove(ctx, id, space, found) {
    if (space !== ORG) {
      return await ctx.call("member.remove", { space, member: { kind: "agent", id } });
    }
    // The app brings it to new spaces by itself.
    if (agentsOf(ctx)[id]?.default) return;
    const before = Array.isArray(found) ? found : [];
    await leaveEverywhere(ctx, id, [...before, ...await usedIn(ctx, id)]);
  },
};
