/**
 * `org.invite`: someone invited to the org by email, with a role, by its
 * owners and admins, in an app serving many orgs: they join when they accept.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { directoryOf, runs } from "../lib/org.ts";

export default defineAction({
  description: "Invites someone to the org by email, with a role; they join when they accept",
  allow: inPerson,
  run: async (ctx, input: {
    /** @pattern ^[^@\s]+@[^@\s]+$ */
    email: string;
    role?: "admin" | "finance" | "member" | "guest";
  }) => {
    const mine = await runs(ctx);
    void mine;
    const role = input.role ?? "member";
    const me = await ctx.as().db.collection("person").findOne({ _id: ctx.actor!.id });
    await directoryOf(ctx).invite({
      email: input.email.toLowerCase(),
      role,
      by: ctx.actor!.id,
      ...(typeof me?.name === "string" ? { from: me.name } : {}),
    });
    return { invited: input.email.toLowerCase(), role };
  },
});
