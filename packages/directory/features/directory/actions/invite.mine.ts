/** `invite.mine`: the invitations waiting for someone's verified email, newest first. The system's. */
import { defineAction } from "pairz";
import type { Invite } from "../collections/invite.ts";
import type { Org } from "../collections/org.ts";

export default defineAction({
  description: "The invitations waiting for an email, with their orgs' names",
  run: async (ctx, input: { email: string }) => {
    const invites = await ctx.db.collection<Invite>("invite").find({
      email: input.email.toLowerCase(),
    }, { sort: { at: -1 } });
    const orgs = invites.length
      ? await ctx.db.collection<Org>("org").find({ _id: { $in: invites.map((i) => i.org) } })
      : [];
    const names = new Map(orgs.map((o) => [o._id, o.name]));
    return {
      invites: invites.filter((i) => names.has(i.org)).map((i) => ({
        id: i._id,
        org: i.org,
        name: names.get(i.org)!,
        role: i.role,
        ...(i.from ? { from: i.from } : {}),
        at: i.at,
      })),
    };
  },
});
