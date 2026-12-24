/**
 * Agents the app has already (`uses`), which join the space if they don't
 * work there (`member.set`); installed for the whole org, every space.
 */
import { ORG } from "pairz/features/spaces/contract";
import type { Install } from "../../contract.ts";
import { agentsOf } from "pairz/features/chat/contract";
import type { Context } from "pairz";
import type { Part, PartKind } from "./kind.ts";

const seated = async (ctx: Context, space: string, agent: string) =>
  !!await ctx.db.collection("member").findOne({ space, member: `agent:${agent}` });

/** An agent's place in a space, and it given one where it has none. */
export const seat = async (ctx: Context, space: string, agent: string): Promise<void> => {
  if (await seated(ctx, space, agent)) return;
  await ctx.call("member.set", { space, member: { kind: "agent", id: agent }, role: "editor" })
    .catch((error: { code?: string }) => {
      // Another run gave it one at the same moment.
      if (error.code !== "duplicate_key") throw error;
    });
};

/** The spaces an agent works in. */
const seatsOf = async (ctx: Context, agent: string): Promise<string[]> =>
  (await ctx.db.collection<{ space: string; on?: string }>("member")
    .find({ member: `agent:${agent}` })).filter((seat) => !seat.on).map((seat) => seat.space);

/** The spaces where a plugin of their own uses the agent. */
const usedIn = async (ctx: Context, agent: string): Promise<string[]> =>
  (await ctx.db.collection<Install>("pluginInstall").find({ scope: "space" }) as Install[])
    .filter(({ state, parts }) =>
      state !== "removed" && Object.values(parts.uses ?? {}).includes(agent)
    ).map(({ space }) => space);

/** The agent joins every space in use, unless the org took it off its team meanwhile. */
export async function joinAll(ctx: Context, install: string, agent: string): Promise<void> {
  const record = await ctx.db.collection<Install>("pluginInstall").findOne({ _id: install });
  if (record?.team?.some((one) => one.agent === agent && one.off)) return;
  const spaces = await ctx.db.collection("space").find({ archived: { $exists: false } });
  for (const { _id } of spaces) await seat(ctx, String(_id), agent);
}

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
    if (space === ORG) await joinAll(ctx, install, key);
    else await seat(ctx, space, key);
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
    const leave = (space: string) =>
      ctx.call("member.remove", { space, member: { kind: "agent", id } });
    if (space !== ORG) return await leave(space);
    // The app brings it to new spaces by itself.
    if (agentsOf(ctx)[id]?.default) return;
    const stays = [...(Array.isArray(found) ? found : []), ...await usedIn(ctx, id)];
    for (const one of await seatsOf(ctx, id)) if (!stays.includes(one)) await leave(one);
  },
};
