/** `password.prune`: password sign-in's counters whose window is over go. Its schedule's. */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Drops password sign-in's counters that are past",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const gone = await ctx.as().db.collection("password_rate").deleteMany({
      until: { $lte: Date.now() },
    });
    return { gone: gone.deletedCount };
  },
});
