/**
 * `agent.update`: changes an agent people made, as the rules let (with the
 * access feature: those who manage every space it works in). One of the
 * app's agents changed is the org's version of it, by the org's owners and
 * admins: only what they change is kept, the rest stays as the app has it.
 * Its model is still the app's to choose, and its `tools` (the whole list,
 * as for any agent) are kept as what they change of the app's, so tools the
 * app adds later reach it.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { listedFor } from "pairz/features/spaces/contract";
import type { AgentDoc } from "../collections/agent.ts";
import { toolChanges, toolsOf } from "../lib/definition.ts";
import {
  type AgentFields,
  checked,
  forbidden,
  likeOf,
  nameOf,
  runsTeam,
} from "../lib/agents.ts";

interface UpdateInput extends AgentFields {
  agent: string;
}

export default defineAction({
  description:
    "Changes an agent people made, or the org's version of one of the app's: what it's shown as, does, is told, uses",
  allow: inPerson,
  atomic: true,
  run: async (ctx, input: UpdateInput) => {
    const { agent, ...given } = input;
    const app = agentsOf(ctx)[agent];
    const found = await ctx.db.collection<AgentDoc>("agent").findOne({ _id: agent });
    if (app) {
      // One of the app's: the org changes its version of it; its model stays the app's to choose.
      if (given.model || given.effort || given.like) {
        throw invalid(`${nameOf(agent, app)}'s model is chosen with the org's tier.`);
      }
      await runsTeam(ctx);
    } else if (!found) throw invalid(`No agent "${agent}" to change.`);
    if (given.like) likeOf(ctx, given.like);
    await checked(
      ctx,
      { ...given, effort: given.effort ?? found?.effort },
      !!(found?.outside || app?.outside),
    );
    const cleared = [
      ...(["description", "icon", "effort", "like"] as const).filter((f) => given[f] === ""),
      ...(given.integrations === null ? ["integrations" as const] : []),
    ];
    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(given).filter(([field, value]) =>
        value !== undefined && !cleared.includes(field as never)
      ),
    );
    // One of the app's keeps only what changes the app's tools; a whole list from before rc.83
    // becomes that too.
    if (app && (given.tools || Array.isArray(found?.tools))) {
      set.tools = toolChanges(given.tools ?? toolsOf(found!.tools!, app.tools), app.tools);
    }
    const changed = await ctx.db.collection("agent").updateOne({ _id: agent }, {
      ...(Object.keys(set).length ? { $set: set } : {}),
      ...(cleared.length ? { $unset: Object.fromEntries(cleared.map((f) => [f, ""])) } : {}),
      ...(app
        ? { $setOnInsert: { in: listedFor(ctx, agent), at: new Date().toISOString() } }
        : {}),
    }, { upsert: !!app });
    if (!app && !changed.matchedCount) throw forbidden(agent);
    return { agent };
  },
});
