/**
 * `space.agents`: every agent, where its list says it works, and in which of
 * these spaces that is: for the queries that say so of several at once
 * (`space.handoffs`, `member.counts`, `member.who`). Which spaces they ask
 * about is theirs to decide: who works in one isn't content.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { everyAgent, type Placed, worksIn } from "../lib/agents.ts";

export default defineAction({
  description: "Where every agent works, and in which of these spaces",
  // Only reads: a query asks it. No `allow`: the queries' own.
  record: false,
  run: async (ctx, { spaces }: { spaces: string[] }): Promise<Working[]> =>
    (await everyAgent(ctx.as())).map((agent) => ({
      ...agent,
      spaces: spaces.filter((space) => worksIn(ctx, agent, space)),
    })),
});

/** An agent, its list, and the spaces asked about it works in. */
export type Working = Placed & { spaces: string[] };
