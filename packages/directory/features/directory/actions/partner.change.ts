/**
 * `partner.change` `{ partner, title, plugin?, plugins?, terms }`: what a
 * partner is from now on, whole: a default plugin or approved plugins left out
 * are none. Its link's name and its org never change. Platform staff, from the
 * console (see lib/staff.ts); trusted code too. Its orgs read it as it stands
 * (`directory.partner()`), so new terms count for payments after this.
 */
import { defineAction, failure } from "pairz";
import { type PartnerSaid, type PartnerTerms, saidOf } from "../lib/partners.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Changes a partner's title, plugins and share, from now on",
  allow: atDirectory,
  run: async (ctx, input: PartnerSaid & { partner: string; terms: PartnerTerms }) => {
    await staffCaller(ctx);
    const said = saidOf(input);
    const { matchedCount } = await ctx.db.collection("partner").updateOne({ _id: input.partner }, {
      $set: { ...said, terms: input.terms },
      ...(said.plugin === undefined ? { $unset: { plugin: "" } } : {}),
    });
    if (!matchedCount) throw failure("not_found", "No such partner", { public: true });
    return { partner: input.partner };
  },
});
