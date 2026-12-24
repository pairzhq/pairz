/** Agents the app has already (`uses`), which join the space if they don't work there (`member.set`). */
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

export const uses: PartKind<Part> = {
  kind: "uses",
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
  create: async (ctx, { key }, { space }, tried) => ({
    id: key,
    ...(await seat(ctx, space, key) && !tried ? { found: true as const } : {}),
  }),
  // What it is is the app's to change, not the space's: here, or not.
  read: (_ctx, id) => Promise.resolve({ agent: id }),
};
