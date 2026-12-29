/**
 * `space.agent`: a space's default responder (with the chat feature): the
 * agent that answers in its conversations when nobody is @named, but where
 * one has its own (`chat.answering`). One of its editors, or null, no agent;
 * chosen by its managers.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { rosterIn } from "../lib/agents.ts";
import { must } from "../lib/can.ts";

export default defineAction({
  description: "Sets a space's default responder: an agent working there, or none",
  allow: people,
  atomic: true,
  run: async (ctx, input: { space: string; agent: string | null }) => {
    await must(ctx, "manage", input.space, `You don't manage "${input.space}".`);
    const system = ctx.as();
    if (
      input.agent !== null && !(await rosterIn(system, input.space)).includes(input.agent)
    ) {
      throw Object.assign(
        new Error(`"${input.agent}" doesn't answer in this space: add it as an editor first.`),
        { code: "invalid" },
      );
    }
    await system.db.collection("space").updateOne({ _id: input.space }, {
      $set: { agent: input.agent },
    });
    return { agent: input.agent };
  },
});
