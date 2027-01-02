/**
 * `space.roster`: who's in a space, for chat (its `roster` resource): the
 * agents that are editors there, its default responder (`space.agent`: the
 * one chosen, else the first; none, when no agent was), and its people. As
 * the asker: a space they don't reach has nobody for them, unless they're
 * present there through a document of it (a contact, in its chat): who
 * answers isn't content, so it's read for them as the system, and only
 * agents are listed. Of a place several spaces see (all of them, `*`; a
 * channel, `thread:<id>`): the agents each of them sees, the org's default
 * responder among them, and everyone who reads it.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import { peopledBy, peopledIn } from "../lib/agents.ts";
import { present, verbsAt } from "../lib/can.ts";
import { ORG } from "../lib/reach.ts";
import { ALL, GUESTS, listOf, thingAt } from "../lib/seen.ts";

type Chosen = { agent?: string | null };

/** Who answers by default: the one chosen, if it works there, else the first; none, if none was. */
const answering = (chosen: string | null | undefined, agents: string[]) =>
  chosen === null ? undefined : chosen && agents.includes(chosen) ? chosen : agents[0];

export default defineAction({
  description: "Who's in a space: its agents, its default responder, and its people",
  record: false,
  atomic: true,
  run: async (ctx, input: { space: string }) => {
    const system = ctx.as();
    if (input.space === ALL || input.space === GUESTS || thingAt(input.space, ctx)) {
      if (!(await verbsAt(ctx, input.space)).has("read")) return { agents: [] };
      const { agents, people } = await peopledBy(system, await listOf(input.space, system));
      const org = await system.db.collection<Chosen>("space").findOne({ _id: ORG });
      const answers = answering(org?.agent, agents);
      return { agents, ...(answers ? { default: answers } : {}), people };
    }
    let reader: Context = ctx;
    const find = () => reader.db.collection<Chosen>("space").findOne({ _id: input.space });
    let space = await find();
    const member = !!space;
    if (!space && await present(ctx, input.space)) {
      reader = system;
      space = await find();
    }
    if (!space) return { agents: [] };
    const { agents, people } = await peopledIn(reader, input.space);
    const answers = answering(space.agent, agents);
    return {
      agents,
      ...(answers ? { default: answers } : {}),
      ...(member ? { people } : {}),
    };
  },
});
