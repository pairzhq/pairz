/**
 * `invitation.accept`: joining the space an invitation to your email is for.
 * Someone already in keeps their role.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { memberKey } from "../lib/reach.ts";
import { checkRole } from "../lib/seat.ts";
import { answerable, refused } from "../lib/invitations.ts";

export default defineAction({
  description: "Joins the space an invitation to your email is for",
  allow: inPerson,
  run: async (ctx, input: { invitation: string }) => {
    const found = await answerable(ctx, input.invitation);
    if (!found.mine) throw refused("forbidden", "No such invitation for you.");
    const key = memberKey(ctx.actor!);
    // An invitation stored before roles were checked by their own names only is checked here.
    checkRole(ctx, key, found.role);
    await ctx.as().transaction(async (tx) => {
      const id = `${found.space}|${key}`;
      const members = tx.db.collection("member");
      if (!await members.findOne({ _id: id })) {
        await members.insertOne({ _id: id, member: key, space: found.space, role: found.role });
      }
      await tx.db.collection("invitation").deleteOne({ _id: found._id });
    });
    return { space: found.space };
  },
});
