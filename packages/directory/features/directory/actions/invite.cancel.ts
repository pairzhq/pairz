/** `invite.cancel`: takes back an invitation the org sent. The system's. */
import { defineAction } from "pairz";

export default defineAction({
  description: "Takes back an org's invitation",
  run: async (ctx, input: { org: string; email: string }) => {
    const gone = await ctx.db.collection("invite").deleteOne({
      _id: `${input.org}|${input.email.toLowerCase()}`,
    });
    return { cancelled: gone.deletedCount > 0 };
  },
});
