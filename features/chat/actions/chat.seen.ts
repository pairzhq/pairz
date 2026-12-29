/**
 * `chat.seen`: a person opened a conversation, so what people said to them
 * there (`mention`) no longer waits for them.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Takes a conversation's mentions off what waits for the person who opened it",
  allow: inPerson,
  // Unrecorded: what someone has looked at is their own, and nothing follows from it.
  record: false,
  run: async (ctx, input: {
    /** @minLength 1 */
    thread: string;
  }) => {
    const { deletedCount } = await ctx.db.collection("mention").deleteMany({
      thread: input.thread,
    });
    return { seen: deletedCount };
  },
});
