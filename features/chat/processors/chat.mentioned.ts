/**
 * A person wrote to others (its `to`: an `@name`, or whom a page sent it to):
 * it waits for each of them until they open its conversation (`mention`,
 * `chat.seen`), once, if they may read it. Agents are answered, not told; what
 * an agent says to someone shows where they talk. Added to an app, it starts
 * at the log's end.
 */
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { agentsNamed } from "../lib/agents.ts";

export default defineProcessor({
  on: "message.created",
  where: { "doc.private": { $ne: true }, "doc.to.0": { $exists: true } },
  as: "chat-mentions",
  start: "now",
  run: async (ctx, event) => {
    if (event.actor?.kind !== "person") return;
    const m = event.data.doc as Message;
    const others = m.to.filter((id) => id !== m.from && !id.startsWith("contact:"));
    const agents = await agentsNamed(ctx, others);
    for (const owner of others.filter((id) => !agents[id])) {
      const theirs = ctx.as({ kind: "person", id: owner }).db.collection("message");
      if (!await theirs.findOne({ _id: m._id })) continue;
      const mention = { owner, message: m._id, thread: m.thread, from: m.from, at: m.at };
      await ctx.db.collection("mention").replaceOne({ _id: `${m._id}:${owner}` }, mention, {
        upsert: true,
      });
    }
  },
});
