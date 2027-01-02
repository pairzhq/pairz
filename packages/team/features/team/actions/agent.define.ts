/**
 * `agent.define`: what agents people made are, by name, for chat (its
 * `agentSources` resource): those the asker meets (the rules say: that
 * work in a space the asker reaches), and the org's versions of the app's
 * agents (what it changed, and where each works), whoever asks: an app's
 * agent is the org's version of it for everyone it talks with, contacts
 * too. Unrecorded, so chat's queries and Views ask it too; there, as a read,
 * it reads only what the asker reads, and a turn gives its prompt the agent
 * it found (chat's turn).
 */
import { defineAction } from "pairz";
import { type Agent, agentsOf } from "pairz/features/chat/contract";
import { listedFor } from "pairz/features/spaces/contract";
import type { AgentDoc } from "../collections/agent.ts";
import { definitionOf } from "../lib/definition.ts";

export default defineAction({
  description: "What agents people made are, by name: those the asker meets",
  record: false,
  run: async (ctx, input: { names: string[] }) => {
    const found: Record<string, Agent> = {};
    if (!input.names.length) return found;
    const declared = agentsOf(ctx);
    const app = input.names.filter((name) => declared[name]);
    const others = input.names.filter((name) => !declared[name]);
    // One of the app's: the org's version of it, over the app's (chat merges them). It's that
    // agent for everyone it talks with, a contact too, so it's read as the system; who may
    // change it is the rules' (agent.update).
    const versions = app.length
      ? await ctx.as().db.collection<AgentDoc>("agent").find({ _id: { $in: app } })
      : [];
    // One people made: as the asker meets it (the rules).
    const made = others.length
      ? await ctx.db.collection<AgentDoc>("agent").find({ _id: { $in: others } })
      : [];
    for (const name of app) {
      const doc = versions.find(({ _id }) => _id === name);
      const list = listedFor(ctx, name, doc?.in);
      found[name] = definitionOf(ctx, { ...doc, _id: name, in: list }, declared[name]);
    }
    for (const doc of made.filter(({ name }) => name)) found[doc._id] = definitionOf(ctx, doc);
    return found;
  },
});
