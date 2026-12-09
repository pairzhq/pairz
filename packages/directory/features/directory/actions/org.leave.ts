/** `org.leave`: someone no longer belongs (their org took them out). The system's. */
import { defineAction } from "pairz";

export default defineAction({
  description: "Someone no longer belongs to an org",
  run: async (ctx, input: { org: string; person: string }) => {
    const left = await ctx.db.collection("membership").deleteOne({
      _id: `${input.org}|${input.person}`,
    });
    return { left: left.deletedCount > 0 };
  },
});
