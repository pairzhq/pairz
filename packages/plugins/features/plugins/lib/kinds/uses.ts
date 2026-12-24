/**
 * Agents the app has already (`uses`), which join the space if they don't
 * work there (`member.set`); installed for the whole org, every space.
 */
import { ORG } from "pairz/features/spaces/contract";
import type { Install } from "../../contract.ts";
import type { Part, PartKind } from "./kind.ts";

/** An agent's place in a space, and it given one where it has none. */
export const seat = async (
  ctx: Parameters<PartKind["create"]>[0],
  space: string,
  agent: string,
): Promise<boolean> => {
  const member = `agent:${agent}`;
  if (await ctx.db.collection("member").findOne({ space, member })) return true;
  await ctx.call("member.set", { space, member: { kind: "agent", id: agent }, role: "editor" });
  return false;
};

/** The agent joins every space in use, unless the org took it off its team meanwhile. */
async function joinAll(ctx: Parameters<PartKind["create"]>[0], install: string, agent: string) {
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
    })),
  check({ key }, { plugin }, app, tell) {
    if (!app.agents.includes(key)) tell("", `this app has no agent "${key}"`);
    else if (Object.hasOwn(plugin.agents, key)) {
      tell("", `"${key}" is one of the plugin's own agents too: call that one otherwise`);
    }
  },
  async create(ctx, { key }, { space, install }, tried) {
    if (space === ORG) await joinAll(ctx, install, key);
    else if (await seat(ctx, space, key) && !tried) return { id: key, found: true };
    return { id: key };
  },
  // What it is is the app's to change, not the space's: here, or not.
  read: (_ctx, id) => Promise.resolve({ agent: id }),
};
