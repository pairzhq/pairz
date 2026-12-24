/**
 * `agent.reset`: drops the org's changes to one of the app's agents, back to
 * the app's, on the team, by the org's owners and admins.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { joinEverywhere } from "pairz/features/spaces/contract";
import type { AgentDoc } from "../collections/agent.ts";
import { runsTeam } from "../lib/agents.ts";

export default defineAction({
  description: "Drops the org's changes to one of the app's agents: back to the app's, on the team",
  allow: inPerson,
  run: async (ctx, input: { agent: string }) => {
    if (!agentsOf(ctx)[input.agent]) {
      throw invalid(`"${input.agent}" isn't one of the app's agents.`);
    }
    await runsTeam(ctx);
    const known = await ctx.db.collection<AgentDoc>("agent").findOne({ _id: input.agent });
    if (!known) return { agent: input.agent };
    await ctx.db.collection("agent").deleteOne({ _id: input.agent });
    if (known.off) await joinEverywhere(ctx, input.agent);
    return { agent: input.agent };
  },
});
