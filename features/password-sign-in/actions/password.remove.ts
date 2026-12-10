/**
 * `password.remove` `{ person }`: their account goes, and every session.
 * The system's alone (no `allow`), and unrecorded. Atomic: it joins its
 * caller's transaction.
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Removes someone's account by identifier: they sign in that way no more",
  record: false,
  atomic: true,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 200
     */
    person: string;
  }) => {
    const gone = await ctx.as().db.collection("password_login").deleteMany({
      person: input.person,
    });
    if (gone.deletedCount) await ctx.as().call("credential.revoke", { person: input.person });
    return { removed: gone.deletedCount > 0 };
  },
});
