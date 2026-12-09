/**
 * `invite.send`: an invitation to an org, by email, from its admins (their
 * org's runtime asks the directory, see lib/member.ts). The person with that
 * verified email sees it when they sign in. The system's.
 */
import { defineAction } from "pairz";

export default defineAction({
  description: "Invites an email to an org, with a role",
  run: async (ctx, input: {
    org: string;
    /** @pattern ^[^@\s]+@[^@\s]+$ */
    email: string;
    role: "admin" | "finance" | "member" | "guest";
    by: string;
    from?: string;
  }) => {
    const email = input.email.toLowerCase();
    const id = `${input.org}|${email}`;
    // Inviting again changes its role; it's still the one invitation.
    await ctx.db.collection("invite").replaceOne({ _id: id }, {
      org: input.org,
      email,
      role: input.role,
      by: input.by,
      ...(input.from ? { from: input.from } : {}),
      at: new Date().toISOString(),
    }, { upsert: true });
    return { invite: id };
  },
});
