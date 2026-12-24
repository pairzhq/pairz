/**
 * `partner.standing` `{ org }`: what the partner that org is sees of itself,
 * or null when it isn't one: its link, the plugins approved for it (and which
 * of their versions may set prices), how many orgs its link brought and how
 * many of them have paid, and its earnings: due, held and paid, worked out
 * now. Counts and amounts only: never which orgs, nor anything in one. The
 * system's: the partner's own org asks (`partner.mine`, lib/member.ts), for
 * itself.
 */
import { defineAction } from "pairz";
import type { Org } from "../collections/org.ts";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import type { PluginVersion } from "../collections/pluginVersion.ts";
import {
  accountOf,
  adapterOf,
  dueBefore,
  inMode,
  partnerIn,
  payoutsOn,
  standings,
} from "../lib/payouts.ts";

export default defineAction({
  description: "What the partner an org is sees of itself: its link, plugins, counts and earnings",
  record: false,
  run: async (ctx, input: { org: string }) => {
    const partner = await partnerIn(ctx, input.org);
    if (!partner) return null;
    const { _id: name, title, plugin, plugins, ended, payee } = partner;
    const set = payoutsOn(ctx);
    const on = set && adapterOf(ctx, set);
    const account = set && accountOf(set, payee);
    const [brought, versions, standing, payouts, ready] = await Promise.all([
      ctx.db.collection<Org>("org").countDocuments({ partner: name, own: { $exists: false } }),
      ctx.db.collection<PluginVersion>("pluginVersion").find({
        plugin: { $in: plugins.map((p) => p.name) },
        withdrawn: { $exists: false },
      }),
      set && standings(ctx, dueBefore(Date.now(), set.hold), name).then((found) => found.get(name)),
      set &&
      ctx.db.collection<PartnerPayout>("partnerPayout").find({ partner: name, ...inMode(set) }, {
        sort: { month: -1 },
        limit: 36,
      }),
      on && account ? on.adapter.ready(account, on.use).then((to) => !!to, () => undefined) : false,
    ]);
    return {
      name,
      title,
      link: `/join/${name}`,
      ...(ended ? { ended } : {}),
      ...(plugin ? { plugin } : {}),
      plugins: plugins.map((p) => ({
        ...p,
        // Versions of it whose prices staff approved, of those approved for this partner.
        priced: versions
          .filter((v) => v.plugin === p.name && (!p.version || v.version === p.version))
          .map((v) => v.version),
      })),
      brought,
      ...(set
        ? {
          earnings: {
            paying: standing?.paying ?? 0,
            pending: standing?.pending ?? 0,
            held: standing?.held ?? 0,
            paid: standing?.paid ?? 0,
            hold: set.hold,
            ...(set.minimum ? { minimum: set.minimum } : {}),
            ...(set.live ? {} : { sandbox: true }),
            payouts: (payouts ?? []).map(({ month, amount, state }) => ({ month, amount, state })),
          },
        }
        : {}),
      // Where it's paid: typed on the provider's page. Absent when the app pays by hand, or not yet.
      ...(on ? { payee: { made: !!account, ...(ready === undefined ? {} : { ready }) } } : {}),
    };
  },
});
