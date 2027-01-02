/**
 * Agents that say where they work, for tests without the team feature (which keeps them in an
 * app): its collection alone. `works` and `leaves` are what someone who manages a space does in
 * its Members screen; with nobody said, the app's own code.
 */
import { type Actor, defineAction, defineFeature, type Runtime } from "../../../runtime/mod.ts";
import { joining, leaving, placesOf } from "../contract.ts";

export const placed = defineFeature({
  name: "placed",
  collections: { agent: { schema: { type: "object" } } },
  resources: { shared: { agent: { list: true, write: "manage", works: true } } },
  actions: {
    /** Where an agent works, whoever asks. */
    "placed.at": defineAction({
      input: { type: "object" },
      record: false,
      run: (ctx, { agent }: { agent: string }) => placesOf(ctx.as(), agent),
    }),
    /** Where it's to work, one the app doesn't declare too. */
    "placed.set": defineAction({
      input: { type: "object" },
      run: async (ctx, { agent, in: list }: { agent: string; in: string[] }) => {
        await ctx.as().db.collection("agent").updateOne({ _id: agent }, {
          $set: { in: list },
          $setOnInsert: { name: agent },
        }, { upsert: true });
      },
    }),
  },
});

const move =
  (change: typeof joining) =>
  async (rt: Runtime, agent: string, space: string, by?: Actor): Promise<void> => {
    const list = change(await rt.call<string[]>("placed.at", { agent }), space);
    if (by) await rt.call("seen.set", { on: "agent", id: agent, in: list }, { actor: by });
    else await rt.call("placed.set", { agent, in: list });
  };

/** The agent works in the space from now on, by whoever says so. */
export const works = move(joining);
/** It works there no more. */
export const leaves = move(leaving);
