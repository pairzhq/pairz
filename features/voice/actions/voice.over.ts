/**
 * `voice.over`: the call ended, and why (see lib/call.ts). What the caller
 * heard of a cut answer goes with it.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { calls } from "../lib/call.ts";

export default defineAction({
  description: "A call ended, and why",
  record: false,
  run: async (ctx, input: {
    call: string;
    /** @maxLength 20 */
    reason: string;
  }) => {
    const found = await calls(ctx).findOne({ _id: input.call });
    if (!found || found.state === "over") return;
    const now = new Date();
    await calls(ctx).updateOne({ _id: input.call }, {
      $set: {
        state: "over",
        over: now.toISOString(),
        reason: input.reason,
        ...(found.started
          ? { seconds: Math.round((now.getTime() - Date.parse(found.started)) / 1000) }
          : {}),
      },
      // What they heard of a cut answer was for the call's own turns.
      $unset: { ticket: "", cut: "" },
    });
  },
});
