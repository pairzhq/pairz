/**
 * `agent.create`: makes an agent where they say (`in`: a space, several, all), named after what it's
 * shown as (`Maya` is called `maya`; `maya-2` when that's taken), from the
 * app's tools and models, or from one the app declares (`from`, to start from
 * what it is). Who may make one there is the rules' business (with the
 * access feature: those who manage that space, and it works there at once).
 * One made for the org (`in: "*"`), by its owners and admins, works in every
 * space, new ones too, and with their guests; it can work `like` one of the
 * app's agents (that one's model, where the app chooses). One from outside
 * (`outside`, for good) works in the spaces it's given, never in all.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { agentsOf } from "pairz/features/chat/contract";
import { ALL, GUESTS, listFor } from "pairz/features/spaces/contract";
import {
  type AgentFields,
  checked,
  firstOf,
  handleFor,
  likeOf,
  runsTeam,
  usualModel,
} from "../lib/agents.ts";

/** @minLength 1 */
type Space = string;

interface CreateInput extends AgentFields {
  // A space's id, or `*`; or the list of where it works.
  in?: Space | Space[];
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
  atomic: true,
  run: async (ctx, input: CreateInput) => {
    const base = input.from ? agentsOf(ctx)[input.from] : undefined;
    if (input.from && !base) throw invalid(`No agent "${input.from}" to start from.`);
    const like = likeOf(ctx, input.like);
    // With no spaces, every agent is everyone's.
    const given = input.in ?? ALL;
    // In all spaces, it works for their guests too, as the app's own do.
    const list = given === ALL ? [ALL, GUESTS] : await listFor(ctx, given);
    const everywhere = list.includes(ALL);
    if (everywhere && ctx.resources.roster) await runsTeam(ctx);
    // One made like one from outside is from there too.
    const outside = input.outside === true || base?.outside === true;
    if (outside && everywhere && ctx.resources.roster) {
      throw invalid("An agent from outside works in the spaces it's given, not in all of them.");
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
      in: list,
      ...(like ? { like } : {}),
      ...(ctx.actor ? { by: `${ctx.actor.kind}:${ctx.actor.id}` } : {}),
      at: new Date().toISOString(),
    });
    return { agent };
  },
});
