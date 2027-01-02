/**
 * `workflow.spaces`: the spaces that see some workflows, by name, for who sees their every card
 * (`watch`): they're told whose each card is, in spaces they're not in too. Everyone else has the
 * others counted, never named. The one place that says so, for the board, a card, its links and
 * the agents' tools.
 */
import { defineAction } from "pairz";
import { PERSONAL, reachOf, type Seen, sees, verbsOn } from "pairz/features/spaces/contract";
import type { NamedSpace, Workflow } from "../contract.ts";

export default defineAction({
  description: "Names the spaces that see workflows, to who sees their every card",
  // Only reads, for the feature's own queries and tools. No `allow`: only code calls it.
  record: false,
  run: async (ctx, { workflows }: { workflows: string[] }): Promise<
    Record<string, NamedSpace[]>
  > => {
    const system = ctx.as();
    const reach = ctx.actor && await reachOf(ctx.actor, system);
    // Read as who asks: one they don't see is as good as not there.
    const watched = (await ctx.db.collection<Workflow>("workflow").find({
      _id: { $in: workflows },
    })).filter(({ watch = [] }) => watch.length && reach && verbsOn(watch, reach).has("read"));
    if (!watched.length) return {};
    const spaces = await system.db.collection<NamedSpace>("space").find(
      { kind: { $ne: PERSONAL } },
      { sort: { name: 1 } },
    );
    const on = (list: Seen) =>
      spaces.filter(({ _id }) => sees(list, _id)).map(({ _id, name }) => ({ _id, name }));
    return Object.fromEntries(watched.map((workflow) => [workflow._id, on(workflow.in)]));
  },
});
