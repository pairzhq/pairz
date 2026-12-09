/**
 * `org.mine`: the orgs someone belongs to, the one they were in last first,
 * and whether they're platform staff. The system's.
 */
import { defineAction } from "pairz";
import type { Membership } from "../collections/membership.ts";
import type { Org } from "../collections/org.ts";
import { isStaff } from "../lib/settings.ts";

export default defineAction({
  description: "The orgs someone belongs to, the one they were in last first, and if they're staff",
  run: async (ctx, input: { person: string; email?: string }) => {
    const memberships = await ctx.db.collection<Membership>("membership").find({
      person: input.person,
    });
    const orgs = memberships.length
      ? await ctx.db.collection<Org>("org").find({
        _id: { $in: memberships.map((m) => m.org) },
      })
      : [];
    const entered = new Map(memberships.map((m) => [m.org, m.entered ?? ""]));
    return {
      orgs: orgs
        .map((o) => ({
          id: o._id,
          name: o.name,
          kind: o.kind,
          ...(o.suspended ? { suspended: true } : {}),
        }))
        // The last entered first, then personal before teams, then by name.
        .sort((a, b) =>
          (entered.get(b.id) ?? "").localeCompare(entered.get(a.id) ?? "") ||
          (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "personal" ? -1 : 1)
        ),
      staff: await isStaff(ctx, input.person, input.email),
    };
  },
});
