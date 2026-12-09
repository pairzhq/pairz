/**
 * `agent.delete`: removes an agent people made, from everywhere it works. One
 * of the app's agents deleted, by the org's owners and admins, is off the
 * org's team: it leaves every space and joins no new one (`agent.restore`
 * puts it back).
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/agents/contract";
import { ORG } from "pairz/features/access/contract";
import type { AgentDoc } from "../collections/agent.ts";
import { leaveEverywhere } from "../lib/everywhere.ts";
import { forbidden, runsTeam, versionOf } from "../lib/agents.ts";

export default defineAction({
  description:
    "Removes an agent people made from everywhere it works, or takes one of the app's off the org's team",
  allow: inPerson,
  run: async (ctx, input: { agent: string }) => {
    const app = agentsOf(ctx)[input.agent];
    const known = await ctx.db.collection<AgentDoc>("agent").findOne({ _id: input.agent });
    if (app) {
      // One of the app's: off the org's team, as the org had it.
      await runsTeam(ctx);
      if (known) {
        await ctx.db.collection("agent").updateOne({ _id: input.agent }, { $set: { off: true } });
      } else await versionOf(ctx, input.agent, app, { off: true });
      await leaveEverywhere(ctx, input.agent);
      return { off: input.agent };
    }
    if (!known) throw invalid(`No agent "${input.agent}" to remove.`);
    if (known.in === ORG) {
      await runsTeam(ctx);
      await leaveEverywhere(ctx, input.agent);
    }
    const gone = await ctx.db.collection("agent").deleteOne({ _id: input.agent });
    if (!gone.deletedCount) throw forbidden(input.agent);
    return { deleted: input.agent };
  },
});
