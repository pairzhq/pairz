/**
 * `partner.payee` `{ org, country?, kind?, email?, back }`: the provider's own
 * page where the partner that org is says how it's paid: `{ url }`. The first
 * time, it's made known to the provider (`country`, `kind`, `email`), and all
 * that's kept is its account there: bank details never pass through the app.
 * The system's: the partner's own org asks (lib/member.ts), once it knows it's
 * one of its owners or admins. Unrecorded, since the page's address opens it
 * for whoever has it; the account kept is on the partner's own record.
 */
import { defineAction, failure, invalid } from "pairz";
import { adapterOf, partnerIn, type PayeeKind, payoutsOf } from "../lib/payouts.ts";

export default defineAction({
  description: "The payout provider's page where a partner says how it's paid",
  // Its answer lets whoever has it say where the money goes.
  record: false,
  run: async (ctx, input: {
    org: string;
    back: string;
    country?: string;
    kind?: PayeeKind;
    email?: string;
  }) => {
    const partner = await partnerIn(ctx, input.org);
    if (!partner) throw failure("not_found", "This org isn't a partner", { public: true });
    const set = payoutsOf(ctx);
    const on = adapterOf(ctx, set);
    if (!on) throw failure("unavailable", "Partners are paid by hand here", { public: true });
    let account = partner.payee?.adapter === set.adapter ? partner.payee?.account : undefined;
    if (!account) {
      if (!input.country || !input.kind) {
        throw invalid("Say the country, and a person or a company");
      }
      if (!input.email) throw invalid("Your account has no email to be paid with");
      ({ account } = await on.adapter.payee({
        key: `partner-payee:${partner._id}${set.live ? "" : ":test"}`,
        name: partner.title,
        email: input.email,
        country: input.country.toUpperCase(),
        kind: input.kind,
      }, on.use));
      await ctx.db.collection("partner").updateOne({ _id: partner._id }, {
        $set: { payee: { adapter: set.adapter!, account } },
      });
    }
    return await on.adapter.form({ account, back: input.back }, on.use);
  },
});
