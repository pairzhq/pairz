/**
 * `agent.reset`: drops the org's changes to one of the app's agents, back to
 * the app's, on the team, by the org's owners and admins.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { broughtTo } from "pairz/features/spaces/contract";
import { joinEverywhere } from "../lib/everywhere.ts";
import { runsTeam, setOff } from "../lib/agents.ts";

export default defineAction({
  description: "Drops the org's changes to one of the app's agents: back to the app's, on the team",
  allow: inPerson,
  run: async (ctx, input: { agent: string }) => {
    if (!agentsOf(ctx)[input.agent]) {
      throw invalid(`"${input.agent}" isn't one of the app's agents.`);
    }
    await runsTeam(ctx);
    const team = await broughtTo(ctx.as().db, ctx);
    if (team.some((one) => one.agent === input.agent && one.off)) {
      await setOff(ctx, input.agent, false);
      await joinEverywhere(ctx, input.agent);
    }
    await ctx.db.collection("agent").deleteOne({ _id: input.agent });
    return { agent: input.agent };
  },
});
