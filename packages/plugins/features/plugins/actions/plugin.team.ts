/**
 * `plugin.team`: takes an agent a plugin brought to the whole org off the
 * org's team, or puts it back, on its install record (spaces' `orgTeams`):
 * whether it joins new spaces. Leaving the spaces it works in, or joining
 * them again, is its caller's (team's `agent.delete` and `agent.restore`):
 * it has no `allow`, so only code calls it, for whoever runs the org.
 */
import { defineAction } from "pairz";
import { must, ORG } from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import { save } from "../lib/install.ts";

export default defineAction({
  description: "Takes an agent a plugin brought off the org's team, or puts it back",
  run: async (ctx, { agent, off }: {
    /** @minLength 1 */
    agent: string;
    off: boolean;
  }) => {
    await must(ctx, "manage", ORG, "Only the org's owners and admins change its team.");
    const system = ctx.as();
    const all = await system.db.collection<Install>("pluginInstall").find({ space: ORG });
    for (const { _id } of all) {
      await save(
        system,
        _id,
        ({ team = [] }) =>
          team.some((one) => one.agent === agent && !one.off === off)
            ? {
              team: team.map((one) =>
                one.agent === agent ? { agent, ...(off ? { off } : {}) } : one
              ),
            }
            : undefined,
      );
    }
    return { agent, off };
  },
});
