/**
 * `payout.prepare` `{}`: as a month begins (its schedule), adds up what it
 * pays, over every org, and says so in an event, `payout.ready` (`{ month,
 * partners, amount }`), for the app to tell its staff. It keeps no total and
 * pays nothing: a staff member approves the amounts as they stand when they
 * look (`payout.list`, `payout.approve`).
 */
import { defineAction } from "pairz";
import { monthOf, payable, payoutsOn } from "../lib/payouts.ts";

export default defineAction({
  description: "Adds up what the month pays partners, and says there's something to approve",
  run: async (ctx, _input: Record<string, never>) => {
    if (!payoutsOn(ctx)) return {};
    const month = monthOf(Date.now());
    const due = [...(await payable(ctx, month)).values()].filter((standing) => standing.pays);
    if (!due.length) return { month, partners: 0 };
    const amount = Math.round(due.reduce((sum, { pays }) => sum + pays * 100, 0)) / 100;
    const ready = { month, partners: due.length, amount };
    await ctx.emit("payout.ready", ready);
    return ready;
  },
});
