/**
 * `space.agents`: who works in each of these spaces, by its id: for the
 * queries that say so of several at once (`space.handoffs`,
 * `member.counts`). Which spaces they ask about is theirs to decide: who
 * works in one isn't content.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { everyAgent, worksIn } from "../lib/agents.ts";

export default defineAction({
  description: "The agents that work in each of these spaces",
  // Only reads: a query asks it. No `allow`: the queries' own.
  record: false,
  run: async (ctx, { spaces }: { spaces: string[] }): Promise<Record<string, string[]>> => {
    const all = await everyAgent(ctx.as());
    return Object.fromEntries(
      spaces.map((space) => [
        space,
        all.filter((agent) => worksIn(ctx, agent, space)).map(({ id }) => id),
      ]),
    );
  },
});
