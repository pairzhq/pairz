/** `api_key.used`: its `who` notes when a key was last used (the system's). */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Notes when a developer key was last used",
  // Bookkeeping: the key's own change is the record.
  record: false,
  run: async (ctx, input: { key: string; at: string }) => {
    await ctx.db.collection("api_key").updateOne({ _id: input.key }, { $set: { used: input.at } });
  },
});
