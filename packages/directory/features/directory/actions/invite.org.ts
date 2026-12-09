/** `invite.org`: an org's invitations waiting, newest first, for its admins. The system's. */
import { defineAction } from "pairz";
import type { Invite } from "../collections/invite.ts";

export default defineAction({
  description: "The invitations an org has waiting",
  run: async (ctx, input: { org: string }) => ({
    invites: (await ctx.db.collection<Invite>("invite").find({ org: input.org }, {
      sort: { at: -1 },
    })).map((i) => ({ id: i._id, email: i.email, role: i.role, at: i.at })),
  }),
});
