/**
 * `space.agent`: a space's default responder (with the chat feature): the
 * agent that answers in its conversations when nobody is @named, but where
 * one has its own (`chat.answering`). One of its editors, or null, no agent;
 * chosen by its managers. The org's (`*`) answers in what several spaces see,
 * one of its team, chosen by who runs the org.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { rosterIn, teamOf } from "../lib/agents.ts";
import { must } from "../lib/can.ts";
import { ORG } from "../lib/reach.ts";

export default defineAction({
  description: "Sets the default responder of a space, or of the org (`*`): an agent working " +
    "there, or none",
  allow: people,
  atomic: true,
  run: async (ctx, input: { space: string; agent: string | null }) => {
    const org = input.space === ORG;
    await must(
      ctx,
      "manage",
      input.space,
      org ? "Only the org's owners and admins do that." : `You don't manage "${input.space}".`,
    );
    const system = ctx.as();
    const working = input.agent === null
      ? []
      : org
      ? await teamOf(system.db, system)
      : await rosterIn(system, input.space);
    if (input.agent !== null && !working.includes(input.agent)) {
      throw Object.assign(
        new Error(
          org
            ? `"${input.agent}" isn't one of the org's agents: every space has to see it first.`
            : `"${input.agent}" doesn't answer in this space: add it as an editor first.`,
        ),
        { code: "invalid" },
      );
    }
    // The org's is kept with the spaces', under its own name: it's no space, so no one lists it.
    await system.db.collection("space").updateOne({ _id: input.space }, {
      $set: { agent: input.agent, ...(org ? { name: "", kind: "org" } : {}) },
    }, { upsert: org });
    return { agent: input.agent };
  },
});
