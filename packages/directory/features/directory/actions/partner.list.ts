/**
 * `partner.list` `{}`: every partner, newest first, with its org's name and
 * how many orgs its link brought; and the app's own terms (`terms`), when it
 * sets any, to start a new one from. Platform staff, for the console (see
 * lib/staff.ts); trusted code too.
 */
import { defineAction } from "pairz";
import type { Org } from "../collections/org.ts";
import type { Partner } from "../collections/partner.ts";
import { settingsOf } from "../lib/settings.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Every partner, newest first, with how many orgs its link brought",
  record: false,
  allow: atDirectory,
  run: async (ctx, _input: Record<string, never>) => {
    await staffCaller(ctx);
    const partners = await ctx.db.collection<Partner>("partner").find({}, { sort: { at: -1 } });
    const orgs = ctx.db.collection<Org>("org");
    const [named, counts] = partners.length
      ? await Promise.all([
        orgs.find({ _id: { $in: partners.map((p) => p.org) } }),
        orgs.aggregate<{ _id: string; n: number }>([
          { $match: { partner: { $in: partners.map((p) => p._id) }, own: { $exists: false } } },
          { $group: { _id: "$partner", n: { $sum: 1 } } },
        ]),
      ])
      : [[], []];
    const names = new Map(named.map((o) => [o._id, o.name]));
    const brought = new Map(counts.map((c) => [c._id, c.n]));
    const terms = settingsOf(ctx).partners?.terms;
    return {
      partners: partners.map(({ _id, ...p }) => ({
        partner: _id,
        org: p.org,
        ...(names.has(p.org) ? { orgName: names.get(p.org) } : {}),
        title: p.title,
        ...(p.plugin ? { plugin: p.plugin } : {}),
        plugins: p.plugins,
        terms: p.terms,
        brought: brought.get(_id) ?? 0,
        ...(p.ended ? { ended: p.ended } : {}),
        by: p.by,
        at: p.at,
      })),
      ...(terms ? { terms } : {}),
    };
  },
});
