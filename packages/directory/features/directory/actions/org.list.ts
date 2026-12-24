/**
 * `org.list` `{ limit?, skip? }`: every org, newest first, with what each last
 * reported (its people, spaces, when it was last active), where its rows live,
 * whether it's suspended and the partner that brought it. Platform staff, for the console (see
 * lib/staff.ts); trusted code too.
 */
import { defineAction } from "pairz";
import type { Org } from "../collections/org.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Every org, newest first, with what each last reported: for staff's console",
  allow: atDirectory,
  run: async (ctx, input: { limit?: number; skip?: number }) => {
    await staffCaller(ctx);
    const orgs = await ctx.db.collection<Org>("org").find({}, {
      sort: { at: -1 },
      limit: input.limit ?? 200,
      skip: input.skip ?? 0,
    });
    const counts = await ctx.db.collection("membership").aggregate<{ _id: string; n: number }>([
      { $group: { _id: "$org", n: { $sum: 1 } } },
    ]);
    const members = new Map(counts.map((c) => [c._id, c.n]));
    return {
      orgs: orgs.map((o) => ({
        id: o._id,
        name: o.name,
        kind: o.kind,
        by: o.by,
        placement: o.placement,
        members: members.get(o._id) ?? 0,
        ...(o.suspended ? { suspended: true } : {}),
        ...(o.partner ? { partner: o.partner } : {}),
        ...(o.summary ? { summary: o.summary } : {}),
        at: o.at,
      })),
    };
  },
});
