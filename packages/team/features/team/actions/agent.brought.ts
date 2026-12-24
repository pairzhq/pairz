/**
 * `agent.brought`: the app's agents on the org's team, in order, and those it
 * took off (`off`): the app's defaults, and those something installed for
 * the whole org brings. For the team's page, whoever asks: unrecorded, so a
 * query asks it, and read as the system, since who's on the team is
 * everyone's to know.
 */
import { defineAction, people } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { broughtTo } from "pairz/features/spaces/contract";

export default defineAction({
  description: "The app's agents on the org's team, and those it took off",
  record: false,
  allow: people,
  run: async (ctx, _: Record<string, never>) => {
    const declared = agentsOf(ctx);
    const team = await broughtTo(ctx.as().db, ctx);
    return {
      agents: team.filter(({ agent }) => declared[agent])
        .map(({ agent, off }) => ({ agent, ...(off ? { off } : {}) })),
    };
  },
});
