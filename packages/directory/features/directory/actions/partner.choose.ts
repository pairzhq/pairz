/**
 * `partner.choose` `{ org, plugin }`: the plugin orgs from now start with, by
 * the partner that org is: one of those staff approved for it, or null for the
 * app's own default. The system's: the partner's own org asks (lib/member.ts),
 * once it knows it's one of its owners or admins.
 */
import { defineAction, failure, invalid } from "pairz";
import { partnerIn } from "../lib/payouts.ts";

export default defineAction({
  description: "Chooses the plugin a partner's new orgs start with, among those approved for it",
  run: async (ctx, input: { org: string; plugin: string | null }) => {
    const partner = await partnerIn(ctx, input.org);
    if (!partner) throw failure("not_found", "This org isn't a partner", { public: true });
    if (input.plugin !== null && !partner.plugins.some((p) => p.name === input.plugin)) {
      throw invalid(`“${input.plugin}” isn't one of the partner's approved plugins`);
    }
    await ctx.db.collection("partner").updateOne(
      { _id: partner._id },
      input.plugin === null ? { $unset: { plugin: "" } } : { $set: { plugin: input.plugin } },
    );
    return { plugin: input.plugin };
  },
});
