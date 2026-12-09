// Moved as the person: they must reach it, and may write where it goes (the spaces' rules).
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Moves a memory to another space",
  allow: inPerson,
  run: async (ctx, input: { memory: string; to: string }) => {
    const { matchedCount } = await ctx.db.collection("memory").updateOne(
      { _id: input.memory },
      { $set: { in: input.to } },
    );
    return { moved: matchedCount > 0 };
  },
});
