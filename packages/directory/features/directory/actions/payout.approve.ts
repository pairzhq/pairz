/**
 * `payout.approve` `{ month, payouts: [{ partner, amount }] }`: approves what
 * this month pays, exactly as it was shown (`payout.list`). Each amount is
 * worked out again: if any isn't what it was, or the month is over, none is
 * approved, and staff look again. Then each is kept as a payout, once for a
 * partner and a month, and sent (`payout.send`, by the Processor that hears
 * it). A platform staff member's, in person: no trusted code, no key and no
 * schedule approves money.
 */
import { defineAction, failure } from "pairz";
import type { Partner } from "../collections/partner.ts";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import { accountOf, adapterOf, monthOf, payable, payoutId, payoutsOf } from "../lib/payouts.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

const changed = () =>
  failure("changed", "The amounts changed since you saw them. Look again, then approve.", {
    public: true,
    status: 409,
  });

export default defineAction({
  description: "Approves what this month pays partners, exactly as it was shown",
  allow: atDirectory,
  run: async (ctx, input: {
    /** @pattern ^\d{4}-\d{2}$ */
    month: string;
    /**
     * @minItems 1
     * @maxItems 1000
     */
    payouts: {
      partner: string;
      /** @exclusiveMinimum 0 */
      amount: number;
    }[];
  }) => {
    const by = await staffCaller(ctx);
    if (!by) throw failure("forbidden", "A staff member approves what's paid");
    const set = payoutsOf(ctx);
    if (input.month !== monthOf(Date.now())) throw changed();
    if (new Set(input.payouts.map((p) => p.partner)).size !== input.payouts.length) throw changed();
    const at = new Date().toISOString();
    const owed = await payable(ctx, input.month);
    const on = adapterOf(ctx, set);
    const docs = await Promise.all(
      input.payouts.map(async ({ partner, amount }): Promise<PartnerPayout> => {
        if (owed.get(partner)?.pays !== amount) throw changed();
        const found = await ctx.db.collection<Partner>("partner").findOne({ _id: partner });
        const account = accountOf(set, found?.payee);
        const ready = on && account ? await on.adapter.ready(account, on.use) : null;
        if (on && !ready) {
          throw failure("no_payee", `${found?.title ?? partner} has nowhere to be paid yet`, {
            public: true,
          });
        }
        return {
          _id: payoutId(set, partner, input.month),
          partner,
          month: input.month,
          amount,
          state: "approved",
          ...(on ? { adapter: set.adapter!, account: account!, to: ready!.to } : {}),
          ...(set.live ? {} : { sandbox: true as const }),
          by,
          at,
        };
      }),
    );
    await ctx.transaction(async (tx) => {
      const payouts = tx.db.collection<PartnerPayout>("partnerPayout");
      // Another staff member approved it meanwhile, or the month's was made already.
      if (await payouts.findOne({ _id: { $in: docs.map((d) => d._id) } })) throw changed();
      // Or approved the month before as this one began, once these amounts were worked out.
      const partner = { $in: docs.map((d) => d.partner) };
      if (await payouts.findOne({ partner, at: { $gte: at } })) throw changed();
      for (const doc of docs) await payouts.insertOne(doc);
    });
    return {
      payouts: docs.length,
      amount: Math.round(docs.reduce((sum, d) => sum + d.amount * 100, 0)) / 100,
    };
  },
});
