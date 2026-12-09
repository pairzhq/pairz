/**
 * `invite.answer`: accepting one makes them belong, with the invitation's
 * role for their first entering; declining forgets it. For the person whose
 * email it's to. The system's.
 */
import { defineAction, failure } from "pairz";
import type { Invite } from "../collections/invite.ts";

export default defineAction({
  description: "Accepts or declines an invitation, for the person whose email it's to",
  run: async (
    ctx,
    input: { invite: string; person: string; email: string; accept: boolean },
  ) => {
    const invites = ctx.db.collection<Invite>("invite");
    const found = await invites.findOne({ _id: input.invite });
    if (!found || found.email !== input.email.toLowerCase()) {
      throw failure("forbidden", "No such invitation for you.", { public: true });
    }
    await ctx.transaction(async (tx) => {
      if (input.accept) {
        const memberships = tx.db.collection("membership");
        const id = `${found.org}|${input.person}`;
        const had = await memberships.findOne({ _id: id });
        await memberships.replaceOne({ _id: id }, {
          org: found.org,
          person: input.person,
          role: found.role,
          at: had?.at ?? new Date().toISOString(),
        }, { upsert: true });
      }
      await tx.db.collection("invite").deleteOne({ _id: found._id });
    });
    return { org: found.org, joined: input.accept };
  },
});
