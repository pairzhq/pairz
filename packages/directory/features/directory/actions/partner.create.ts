/**
 * `partner.create` `{ partner, org, title, plugin?, plugins?, terms? }`: makes
 * an org a partner, its link `/join/<partner>`. Platform staff, from the
 * console (see lib/staff.ts); trusted code too. Its terms are what staff say,
 * else the app's (`directory.partners.terms`): with neither, it's refused,
 * since nobody agreed to any. An org is one partner, and a name is one
 * partner's for good, an ended one's too: orgs keep it.
 */
import { defineAction, failure, invalid } from "pairz";
import type { Partner } from "../collections/partner.ts";
import { newPartnerName, type PartnerSaid, type PartnerTerms, saidOf } from "../lib/partners.ts";
import { settingsOf } from "../lib/settings.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Makes an org a partner, with a link that brings people to the app",
  allow: atDirectory,
  run: async (ctx, input: PartnerSaid & { partner: string; org: string; terms?: PartnerTerms }) => {
    const by = await staffCaller(ctx) ?? "system";
    const partner = newPartnerName(input.partner);
    const said = saidOf(input);
    const terms = input.terms ?? settingsOf(ctx).partners?.terms;
    if (!terms) throw invalid("Say the partner's share");
    await ctx.transaction(async (tx) => {
      if (!await tx.db.collection("org").findOne({ _id: input.org })) {
        throw failure("not_found", "No such org", { public: true });
      }
      const partners = tx.db.collection<Partner>("partner");
      if (await partners.findOne({ _id: partner })) {
        throw invalid(`“${partner}” is already a partner's link`);
      }
      const had = await partners.findOne({ org: input.org });
      if (had) throw invalid(`This org is a partner already: “${had._id}”`);
      await partners.insertOne({
        _id: partner,
        org: input.org,
        ...said,
        terms,
        by,
        at: new Date().toISOString(),
      });
    });
    return { partner };
  },
});
