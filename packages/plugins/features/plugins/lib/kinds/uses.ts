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
import { agentsOf } from "pairz/features/chat/contract";
import type { Context } from "pairz";
import { installsIn } from "../record.ts";
import type { Part, PartKind } from "./kind.ts";

const seated = async (ctx: Context, space: string, agent: string) =>
  !!await ctx.db.collection("member").findOne({ space, member: `agent:${agent}` });

/** The spaces where a plugin of their own uses the agent. */
const usedIn = async (ctx: Context, agent: string): Promise<string[]> =>
  (await installsIn(ctx, { scope: "space" }))
    .filter(({ parts }) => Object.values(parts.uses ?? {}).includes(agent))
    .map(({ space }) => space);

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
  async create(ctx, { key }, { space }) {
    const seats = await seatsOf(ctx, key);
    if (space === ORG) {
      await joinEverywhere(ctx, key);
      return { id: key, ...(seats.length ? { found: seats } : {}) };
    }
    if (seats.includes(space)) return { id: key, found: true };
    await joinSpace(ctx, space, key);
    return { id: key };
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
