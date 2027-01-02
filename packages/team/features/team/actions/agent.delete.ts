/**
 * `agent.delete`: removes an agent people made, from everywhere it works, by
 * who manages every space it works in. One of the app's stays the app's: taken
 * off the org's team, by its owners and admins, it works in no space until
 * someone gives it one (`seen.set`), as the org had it.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import type { AgentDoc } from "../collections/agent.ts";
import { forbidden } from "../lib/agents.ts";

export default defineAction({
  description:
    "Removes an agent people made from everywhere it works, or takes one of the app's out of every space",
  allow: inPerson,
  atomic: true,
  run: async (ctx, input: { agent: string }) => {
    if (agentsOf(ctx)[input.agent]) {
      await ctx.call("seen.set", { on: "agent", id: input.agent, in: [] });
      return { off: input.agent };
    }
    const agents = ctx.db.collection<AgentDoc>("agent");
    if (!await agents.findOne({ _id: input.agent })) {
      throw invalid(`No agent "${input.agent}" to remove.`);
    }
    const gone = await agents.deleteOne({ _id: input.agent });
    if (!gone.deletedCount) throw forbidden(input.agent);
    return { deleted: input.agent };
  },
});
