/** Names one of the person's computers, as every space it's in shows it. */
import { defineAction, people } from "../../../runtime/mod.ts";
import { mirror } from "../lib/desks.ts";

export default defineAction({
  description: "Names one of your computers",
  allow: people,
  run: async (ctx, input: {
    computer: string;
    /**
     * @minLength 1
     * @maxLength 64
     */
    name: string;
  }) => {
    const { matchedCount } = await ctx.db.collection("computer").updateOne(
      { _id: input.computer },
      { $set: { name: input.name.trim() } },
    );
    if (matchedCount) await mirror(ctx, input.computer, { name: input.name.trim() });
    return { renamed: matchedCount > 0 };
  },
});
