/**
 * `org.role`: someone's role in the org, changed by its owners and admins.
 * Only owners make or unmake owners, and an org always keeps one.
 */
import { defineAction, forbidden, inPerson, invalid } from "../../../runtime/mod.ts";
import { type OrgRole, orgRoleOf } from "../lib/reach.ts";
import { join, keepsAnOwner, runs } from "../lib/org.ts";

export default defineAction({
  description: "Changes someone's role in the org",
  allow: inPerson,
  run: async (ctx, input: { person: string; role: OrgRole }) => {
    const mine = await runs(ctx);
    const theirs = await orgRoleOf({ kind: "person", id: input.person }, ctx.as());
    if (!theirs) throw invalid("They aren't in this org.");
    if ((input.role === "owner" || theirs === "owner") && mine !== "owner" && mine !== "staff") {
      throw forbidden("Only owners make or unmake owners.");
    }
    await keepsAnOwner(ctx, input.person, input.role);
    await join(ctx, input.person, input.role);
    return { role: input.role };
  },
});
