/**
 * `agent.restore`: puts one of the app's agents the org took off its team back
 * on it, as the org had it, by its owners and admins.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { joinEverywhere } from "pairz/features/spaces/contract";
import { runsTeam } from "../lib/agents.ts";

export default defineAction({
  description: "Puts one of the app's agents the org took off its team back on it",
  allow: inPerson,
  run: async (ctx, input: { agent: string }) => {
    if (!agentsOf(ctx)[input.agent]) {
      throw invalid(`"${input.agent}" isn't one of the app's agents.`);
    }
    await runsTeam(ctx);
    await ctx.db.collection("agent").updateOne({ _id: input.agent }, { $unset: { off: "" } });
    await joinEverywhere(ctx, input.agent);
    return { agent: input.agent };
  },
});
