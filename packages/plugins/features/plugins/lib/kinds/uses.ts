/**
 * Agents the app has already (`uses`): each works in the spaces the install is
 * for, besides those where it did (`seen.set` on `agent`).
 */
import { inEither, ORG, placesOf, sees, spacesOn } from "pairz/features/spaces/contract";
import { agentsOf } from "pairz/features/chat/contract";
import { allHave, installsIn } from "../record.ts";
import type { Part, PartKind } from "./kind.ts";

export const uses: PartKind<Part> = {
  kind: "uses",
  of: "agent",
  on: (app) => !!app.actions["seen.set"],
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
  async create(ctx, { key }, { list }) {
    const before = await placesOf(ctx.as(), key);
    if (allHave(list, before)) return { id: key, found: true };
    await ctx.call("seen.set", {
      on: "agent",
      id: key,
      in: before.length ? inEither(before, list) : list,
    });
    // Where it was before any plugin: one that brought it knows.
    const other = (await installsIn(ctx.as(), {}))
      .find(({ parts, found }) => parts.uses?.[key] === key && found.uses?.[key] !== true);
    const found = other ? other.found.uses?.[key] : before.length ? before : undefined;
    return { id: key, ...(found ? { found } : {}) };
  },
  seen: (ctx, id) => placesOf(ctx.as(), id),
  // What it is is the app's to change, not theirs: here, or not. Whether all spaces have it is said
  // by itself.
  async read(ctx, id, list) {
    const now = await placesOf(ctx.as(), id);
    return list.includes(ORG) || spacesOn(list).some((space) => sees(now, space))
      ? { agent: id }
      : undefined;
  },
  would: ({ key }) => ({ agent: key }),
  async remove(ctx, id, before = []) {
    // The app's own, which every space has by itself.
    if (agentsOf(ctx)[id]?.default) return;
    await ctx.call("seen.set", { on: "agent", id, in: before });
  },
};
