/**
 * `voice.heard`: the caller cut what an agent said short (a message), and
 * heard this much of it (the agent is told, the next turn: views/context/voice.ts).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { calls } from "../lib/call.ts";

export default defineAction({
  description: "A caller cut an answer short: what they heard of it",
  record: false,
  run: async (ctx, input: { call: string; message: string; heard: string }) => {
    await calls(ctx).updateOne({ _id: input.call, state: "live" }, {
      $set: { cut: { message: input.message, heard: input.heard.slice(0, 1_000) } },
    });
  },
});
