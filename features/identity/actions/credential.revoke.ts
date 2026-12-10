/**
 * `credential.revoke`: every session of a person ends (taking someone out of
 * an org, a password replaced). Atomic: in a transaction, their browsers end
 * once it commits.
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Ends every session of a person: they're out, wherever they're signed in",
  atomic: true,
  // No `allow`: the system's (taking someone out of an org).
  run: async (ctx, input: { person: string }) => {
    const ended = await ctx.db.collection("credential").deleteMany({ person: input.person });
    // Their browsers go too, and who a request of theirs was, kept a moment, is forgotten.
    await ctx.disconnect({ kind: "person", id: input.person });
    return { ended: ended.deletedCount };
  },
});
