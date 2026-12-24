/**
 * `payout.send` `{ payout }`: sends one staff approved, through the app's
 * `payouts` adapter, or asks after one that was sent. Asked again, it sends
 * nothing twice (see `follow` in lib/payouts.ts). The system's: a Processor
 * calls it when a payout is approved, and `payout.check` each day.
 */
import { defineAction, failure } from "pairz";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import { follow } from "../lib/payouts.ts";

export default defineAction({
  description: "Sends a payout staff approved, or asks after one that was sent",
  run: async (ctx, input: { payout: string }) => {
    const payouts = ctx.db.collection<PartnerPayout>("partnerPayout");
    const payout = await payouts.findOne({ _id: input.payout });
    if (!payout) throw failure("not_found", "No such payout");
    await follow(ctx, payout);
    return { state: (await payouts.findOne({ _id: input.payout }))!.state };
  },
});
