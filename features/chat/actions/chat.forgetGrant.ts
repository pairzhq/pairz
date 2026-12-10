/** `chat.forgetGrant`: takes back a yes the person gave: the rules reach only their own. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Takes back what you let an agent do without asking",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    grant: string;
  }) => {
    const gone = await ctx.db.collection("grant").deleteOne({ _id: input.grant });
    return { forgotten: gone.deletedCount > 0 };
  },
});
