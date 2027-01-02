/**
 * `agent.reset`: drops the org's changes to one of the app's agents, back to
 * what the app says it is, by the org's owners and admins. Where it works
 * stays as it is.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { runsTeam } from "../lib/agents.ts";
import { CHANGES } from "../lib/definition.ts";

export default defineAction({
  description: "Drops the org's changes to one of the app's agents: back to the app's",
  allow: inPerson,
  run: async (ctx, input: { agent: string }) => {
    if (!agentsOf(ctx)[input.agent]) {
      throw invalid(`"${input.agent}" isn't one of the app's agents.`);
    }
    await runsTeam(ctx);
    await ctx.db.collection("agent").updateOne({ _id: input.agent }, {
      $unset: Object.fromEntries(CHANGES.map((field) => [field, ""])),
    });
    return { agent: input.agent };
  },
});
