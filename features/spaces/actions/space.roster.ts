/**
 * `space.roster`: who's at a place, for chat (its `roster` resource): a
 * space, or what several or all see (`*`, a channel of theirs: `thread:t1`).
 * The agents that work there, its default responder (the space's `agent`,
 * else the org's, else the first; none, when no agent was chosen), and its
 * people. As the asker: a place they don't reach has nobody for them, unless
 * they're present there through a document of it (a contact, in its chat):
 * who answers isn't content, so they're told, and only of the agents.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Space } from "../collections/space.ts";
import { type Roster, rosterAt } from "../lib/agents.ts";
import { present, verbsAt } from "../lib/can.ts";
import { listOf, only } from "../lib/seen.ts";

export default defineAction({
  description: "Who's in a space: its agents, its default responder, and its people",
  record: false,
  atomic: true,
  run: async (ctx, input: { space: string }): Promise<Roster> => {
    const space = only(await listOf(input.space, ctx.as()));
    // Who's in a space isn't content: an agent reads it as far as its person reaches.
    const spaces = (reader: Context) =>
      space ? reader.db.collection<Space>("space").findOne({ _id: space }) : Promise.resolve(null);
    const found = await spaces(ctx);
    const there = space ? !!found : (await verbsAt(ctx, input.space)).has("read");
    if (!there && !await present(ctx, space ?? input.space)) return { agents: [] };
    return await rosterAt(ctx, input.space, found ?? await spaces(ctx.as()), there);
  },
});
