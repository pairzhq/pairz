/**
 * `payout.settle` `{ partner, month, paid, ref? }`: what became of a payout
 * that staff pay by hand (the app has no `payouts` adapter), or that its
 * provider never clearly answered about and may no longer be sent: it was
 * paid (`ref`: what the bank calls it), or it never went, and is owed again.
 * Look it up at the provider first. Any other payout is its provider's to
 * say. Platform staff, from the console (see lib/staff.ts).
 */
import { defineAction, failure } from "pairz";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import { byHand, payoutId, payoutsOf } from "../lib/payouts.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Says what became of a payout made by hand: it was paid, or never went",
  allow: atDirectory,
  run: async (ctx, input: {
    partner: string;
    month: string;
    paid: boolean;
    /** @maxLength 200 */
    ref?: string;
  }) => {
    await staffCaller(ctx);
    const payouts = ctx.db.collection<PartnerPayout>("partnerPayout");
    const _id = payoutId(payoutsOf(ctx), input.partner, input.month);
    const payout = await payouts.findOne({ _id });
    if (!payout) throw failure("not_found", "No such payout", { public: true });
    if (!byHand(payout)) {
      throw failure("not_by_hand", "This payout's provider says what becomes of it", {
        public: true,
      });
    }
    const now = new Date().toISOString();
    await payouts.updateOne({ _id, state: "approved" }, {
      $set: input.paid
        ? { state: "paid", sent: now, heard: now, ...(input.ref ? { ref: input.ref } : {}) }
        : { state: "failed", heard: now },
      ...(input.paid ? { $unset: { why: "" } } : {}),
    });
    return { state: input.paid ? "paid" as const : "failed" as const };
  },
});
