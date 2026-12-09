/**
 * `invitation.decline`: turning down an invitation to your email. A space's
 * managers take one back the same way.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { answerable } from "../lib/invitations.ts";

export default defineAction({
  description: "Turns down an invitation to your email; a space's managers take one back",
  allow: inPerson,
  run: async (ctx, input: { invitation: string }) => {
    const found = await answerable(ctx, input.invitation);
    await ctx.as().db.collection("invitation").deleteOne({ _id: found._id });
    return { declined: found._id };
  },
});
