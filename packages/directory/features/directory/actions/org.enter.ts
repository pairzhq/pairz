/**
 * `org.enter`: whether someone may go in (a member, or staff), and how: the
 * role they join with the first time, and where the org lives. The system's.
 */
import { defineAction, failure } from "pairz";
import type { Membership } from "../collections/membership.ts";
import type { Org } from "../collections/org.ts";
import { isStaff } from "../lib/settings.ts";

export default defineAction({
  description:
    "Whether someone may go into an org, and how: the role they join with, whether as staff " +
    "(asked for, or staff who don't belong to it), and where it lives",
  run: async (ctx, input: { org: string; person: string; email?: string; staff?: boolean }) => {
    const org = await ctx.db.collection<Org>("org").findOne({ _id: input.org });
    if (!org) {
      throw failure("forbidden", "No such org, or not one you belong to.", { public: true });
    }
    const memberships = ctx.db.collection<Membership>("membership");
    const mine = await memberships.findOne({ _id: `${input.org}|${input.person}` });
    // Staff who belong to an org go in as one of its people, unless they ask.
    const staff = (!mine || input.staff === true) &&
      await isStaff(ctx, input.person, input.email);
    if (!mine && !staff) {
      throw failure("forbidden", "No such org, or not one you belong to.", { public: true });
    }
    if (input.staff === true && !staff) throw failure("forbidden", "Staff only.", { public: true });
    if (org.suspended && !staff) {
      throw failure("forbidden", "This org is suspended.", { public: true });
    }
    if (mine) {
      await memberships.updateOne({ _id: mine._id }, {
        $set: { entered: new Date().toISOString() },
      });
    }
    return {
      org: { id: org._id, name: org.name, kind: org.kind, placement: org.placement },
      ...(mine?.role ? { role: mine.role } : {}),
      staff,
    };
  },
});
