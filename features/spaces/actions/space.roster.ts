/**
 * `space.roster`: who's in a space, for chat (its `roster` resource): the
 * agents that are editors there, its default responder (`space.agent`: the
 * one chosen, else the first; none, when no agent was), and its people. As
 * the asker: a space they don't reach has nobody for them, unless they're
 * present there through a document of it (a contact, in its chat): who
 * answers isn't content, so it's read for them as the system, and only
 * agents are listed.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import { peopledIn } from "../lib/agents.ts";
import { present } from "../lib/can.ts";

export default defineAction({
  description: "Who's in a space: its agents, its default responder, and its people",
  record: false,
  atomic: true,
  run: async (ctx, input: { space: string }) => {
    let reader: Context = ctx;
    const find = () =>
      reader.db.collection<{ agent?: string | null }>("space").findOne({ _id: input.space });
    let space = await find();
    const member = !!space;
    if (!space && await present(ctx, input.space)) {
      reader = ctx.as();
      space = await find();
    }
    if (!space) return { agents: [] };
    const { agents, people } = await peopledIn(reader, input.space);
    const chosen = space.agent;
    const answers = chosen === null
      ? undefined
      : chosen && agents.includes(chosen)
      ? chosen
      : agents[0];
    return {
      agents,
      ...(answers ? { default: answers } : {}),
      ...(member ? { people } : {}),
    };
  },
});
