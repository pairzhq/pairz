/** Sends each payout as staff approve it, at least once: its key makes it one payment. */
import { defineProcessor } from "pairz";

export default defineProcessor({
  on: "partnerPayout.created",
  key: (event) => event.id,
  run: async (ctx, event) => {
    const { _id } = event.data.doc as { _id: string };
    await ctx.call("payout.send", { payout: _id });
  },
});
