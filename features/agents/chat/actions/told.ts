/**
 * `chat.told`: what `agent` was told in the messages it sees in a thread
 * (their `told`, private), by message: what `thread.prompt` counts, so its
 * turn part, read by anyone, has only what the agent would be told anew.
 * Trusted code only, and unrecorded: a read calls it.
 */
import { defineAction } from "../../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";

export const toldAction = defineAction({
  description: "What an agent was told in the messages it sees in a thread, by message",
  input: {
    type: "object",
    properties: { thread: { type: "string" }, agent: { type: "string" } },
    required: ["thread", "agent"],
    additionalProperties: false,
  },
  record: false,
  run: async (ctx, input) => {
    // The prompt's own read of the thread, as trusted code, which reads private fields.
    const system = ctx.as();
    const thread = await system.db.collection<Thread>("thread").findOne({ _id: input.thread });
    const since = thread ? await system.render("history.since", thread) : null;
    if (since === null) return {};
    const seen = await system.db.collection<Message>("message").query<Message[]>("visible", {
      ...input,
      ...(typeof since === "string" ? { since } : {}),
    });
    return Object.fromEntries(
      seen.flatMap((m) => m.from === input.agent && m.told?.length ? [[m._id, m.told]] : []),
    );
  },
});
