/**
 * `billing.spent` `{ price }`: the ledger, as it records a use (the `usage`
 * resource names it): its price comes off `room`, in memory, before the
 * record goes.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { rooms } from "../lib/standing.ts";

export default defineAction({
  description: "Takes a use's price off what the org can still spend",
  record: false,
  run: async (ctx, input: { price: number }) => {
    if (!settingsOf(ctx).enforce) return;
    await rooms(ctx).updateOne({ _id: "room" }, {
      $inc: { credits: -input.price, budget: -input.price },
    }).catch((error) => {
      // A use recorded from a read: its record goes, and the next working-out counts it.
      if ((error as Error).message !== "Queries are read-only") throw error;
    });
  },
});
