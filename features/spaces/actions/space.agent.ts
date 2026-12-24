/**
 * `space.agent`: which agent answering in a space answers its new chats
 * (with the chat feature): one of its editors, chosen by its managers.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { rosterIn } from "../lib/agents.ts";
import { must } from "../lib/can.ts";

export default defineAction({
  description: "Chooses the agent that answers a space's new chats: one working there",
  allow: people,
  atomic: true,
  run: async (ctx, input: { space: string; agent: string }) => {
    await must(ctx, "manage", input.space, `You don't manage "${input.space}".`);
    const system = ctx.as();
    if (!(await rosterIn(system, input.space)).includes(input.agent)) {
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
