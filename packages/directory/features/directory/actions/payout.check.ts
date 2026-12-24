/**
 * `payout.check` `{}`: sends what's approved and not sent yet, and asks after
 * what was sent: whether it arrived, failed or came back (a bank may send it
 * back days later). Each day, by its schedule, and when platform staff say,
 * from the console (see lib/staff.ts).
 */
import { defineAction } from "pairz";
import { payoutsOn, unsettled } from "../lib/payouts.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Sends what's approved and not sent yet, and asks after what was sent",
  allow: atDirectory,
  run: async (ctx, _input: Record<string, never>) => {
    await staffCaller(ctx);
    if (!payoutsOn(ctx)) return { asked: 0 };
    const found = await unsettled(ctx);
    let failed = 0;
    for (const { _id } of found) {
      // One its provider can't answer about now is asked about tomorrow: the others go on.
      await ctx.as().call("payout.send", { payout: _id }).catch((error) => {
        failed++;
        console.error(`payouts: couldn't ask after ${_id}:`, (error as Error).message);
      });
    }
    return { asked: found.length, failed };
  },
});
