/**
 * `org.report`: what an org last reported of itself (its people and spaces,
 * when it was last active), for staff's console. The system's: the directory
 * asks the org while it's used.
 */
import { defineAction } from "pairz";

export default defineAction({
  description: "Keeps what an org last reported of itself, for the console",
  run: async (
    ctx,
    { org, ...summary }: { org: string; people?: number; spaces?: number; active?: string },
  ) => {
    await ctx.db.collection("org").updateOne({ _id: org }, {
      $set: { summary: { ...summary, at: new Date().toISOString() } },
    });
    return {};
  },
});
