/**
 * `agent.create`: makes an agent where they say (`in`), named after what it's
 * shown as (`Maya` is called `maya`; `maya-2` when that's taken), from the
 * app's tools and models, or from one the app declares (`from`, to start from
 * what it is). Who may make one where it belongs is the rules' business (with
 * the access feature: those who manage that space). One made for the org
 * (`in: "*"`), by its owners and admins, joins every space in use, and new
 * ones as they're made; it can work `like` one of the app's agents (that
 * one's model, where the app chooses). One from outside (`outside`, for good)
 * belongs to one space, never to the whole org.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { ORG } from "pairz/features/spaces/contract";
import { joinEverywhere } from "../lib/everywhere.ts";
import {
  type AgentFields,
  checked,
  firstOf,
  handleFor,
  likeOf,
  runsTeam,
  usualModel,
} from "../lib/agents.ts";

interface CreateInput extends AgentFields {
  in?: string;
  // One the app declares, to start from what it is.
  from?: string;
  // It comes from outside: held to less than the org's own, for good.
  outside?: true;
  /**
   * @minLength 1
   * @maxLength 60
   */
  name: string;
}

export default defineAction({
  description: "Makes an agent, where you say; it's called by a name made from what it's shown as",
  allow: inPerson,
  run: async (ctx, input: CreateInput) => {
    const base = input.from ? agentsOf(ctx)[input.from] : undefined;
    if (input.from && !base) throw invalid(`No agent "${input.from}" to start from.`);
    const like = likeOf(ctx, input.like);
    if (input.in === ORG) await runsTeam(ctx);
    // One made like one from outside is from there too.
    const outside = input.outside === true || base?.outside === true;
    if (outside && input.in === ORG) {
      throw invalid("An agent from outside works in one space, not the whole org.");
    }
    const integrations = input.integrations === undefined
      ? base?.integrations
      : input.integrations ?? undefined;
    // With tiers, its model is its kind's in the tier in force; this one stands where none applies.
    const model = input.model ?? firstOf(like ? agentsOf(ctx)[like]?.model : undefined) ??
      firstOf(base?.model) ?? usualModel(ctx);
    if (!model) throw invalid("Say which model it uses.");
    const description = input.description ?? base?.description;
    const tools = input.tools ?? base?.tools;
    const effort = input.effort ?? base?.effort;
    await checked(ctx, { ...input, model, tools, effort }, outside);
    const agent = await handleFor(ctx, input.name);
    await ctx.db.collection("agent").insertOne({
      _id: agent,
      name: input.name.trim(),
      ...(description ? { description } : {}),
      instructions: input.instructions ?? base?.instructions ??
        `You are ${input.name.trim()}.${description ? ` ${description}` : ""}`,
      model,
      ...(effort ? { effort } : {}),
      ...(tools ? { tools } : {}),
      ...(integrations ? { integrations } : {}),
      ...(outside ? { outside } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
      ...(input.in ? { in: input.in } : {}),
      ...(like ? { like } : {}),
      ...(ctx.actor ? { by: `${ctx.actor.kind}:${ctx.actor.id}` } : {}),
      at: new Date().toISOString(),
    });
    // The org's own works in every space.
    if (input.in === ORG) await joinEverywhere(ctx, agent);
    return { agent };
  },
});
