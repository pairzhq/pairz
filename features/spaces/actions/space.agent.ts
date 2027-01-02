/**
 * `space.agent`: a place's default responder (with the chat feature): the
 * agent that answers in its conversations when nobody is @named, but where
 * one has its own (`chat.answering`). A space's, chosen by its managers; the
 * org's (`*`), by its owners and admins: it answers where several spaces see
 * a conversation, and in the spaces that chose nobody. One that works there,
 * null for no agent, or nothing said, to follow the org (the org itself: the
 * first agent there).
 */
import { defineAction, invalid, people } from "../../../runtime/mod.ts";
import { agentsAt, placesOf } from "../lib/agents.ts";
import { must } from "../lib/can.ts";
import { ORG } from "../lib/reach.ts";
import { ALL } from "../lib/seen.ts";

export default defineAction({
  description: "Sets the default responder of a space, or the org's (`*`): an agent, or none",
  allow: people,
  atomic: true,
  run: async (ctx, { space, agent }: { space: string; agent?: string | null }) => {
    await must(
      ctx,
      "manage",
      space,
      space === ORG
        ? "Only the org's owners and admins choose who answers for it."
        : `You don't manage "${space}".`,
    );
    const system = ctx.as();
    // The org's answers where nobody was chosen, and it may have left a space or two.
    const works = async (one: string) =>
      space === ORG
        ? (await placesOf(system, one)).includes(ALL)
        : (await agentsAt(system, space)).includes(one);
    if (agent && !await works(agent)) {
      throw invalid(`"${agent}" doesn't work there: add it first.`);
    }
    await system.db.collection(space === ORG ? "org" : "space").updateOne(
      { _id: space },
      agent === undefined ? { $unset: { agent: "" } } : { $set: { agent } },
      { upsert: space === ORG },
    );
    return { agent: agent ?? null };
  },
});
