/**
 * `routine.pause`, by its maker or who manages all its spaces: its timer goes,
 * and it doesn't run until it's resumed (`routine.resume`). Something else
 * may pause it, as the system, when what it answers to is gone, saying why
 * (`why`): people read that on its page.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { type ById, disarm, editable } from "../lib/routines.ts";

export default defineAction({
  description: "Pauses a routine: it doesn't run until it's resumed",
  allow: people,
  run: async (
    ctx,
    { routine, why }: ById & {
      // What people read as the reason, when it isn't theirs: "Its column was removed."
      /**
       * @minLength 1
       * @maxLength 300
       */
      why?: string;
    },
  ) => {
    const found = await editable(ctx, routine);
    if (found.paused && !why) return { routine, paused: found.paused };
    const paused = found.paused ?? new Date().toISOString();
    await ctx.db.collection("routine").updateOne({ _id: routine }, {
      $set: { paused, ...(why ? { pausedFor: why } : {}) },
      $unset: { next: "" },
    });
    await disarm(ctx, routine);
    return { routine, paused };
  },
});
