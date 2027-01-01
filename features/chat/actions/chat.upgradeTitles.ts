/**
 * `chat.upgradeTitles`: until 1.0.0-rc.131 a thread said whether an agent might name it (`renamable`).
 * Any may now (`chat.rename`), so no thread says it. It runs once per store, as the owner first
 * starts with it, before anything else runs (one of chat's `upgrades`: a deploy).
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Takes off threads what said an agent might name them",
  run: async (ctx) => {
    const { modifiedCount } = await ctx.as().db.collection("thread").updateMany(
      { renamable: { $exists: true } },
      { $unset: { renamable: "" } },
    );
    return { threads: modifiedCount };
  },
});
