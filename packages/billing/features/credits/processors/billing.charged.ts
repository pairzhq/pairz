/**
 * `billing.charged`: hears what each saved event charged for (the entries it
 * carries with a price), and takes it off what the org can still spend, kept
 * in memory (collections/billingRoom.ts); and what one used that cost
 * something and nobody was charged for, off what it may of that. What's given
 * back by a correction goes back on.
 *
 * A model call asks whether the org can spend first, which starts its plan. What
 * a plugin's price charges asks nobody (a card finished), so the plan starts
 * with it: else none of it would count until someone looked.
 */
import { defineProcessor, type Event } from "pairz";
import { unchargedIn } from "pairz/features/usage/contract";
import { settingsOf } from "../lib/settings.ts";
import { charge, ensurePlan } from "../lib/standing.ts";

export default defineProcessor({
  on: "*",
  where: { usage: { $exists: true } },
  // What came before it began is in what's kept already.
  start: "now",
  // It adds up: no event waits for another.
  key: (event: Event) => event.id,
  run: async (ctx, event) => {
    if (!settingsOf(ctx).enforce) return;
    const price = event.usage!.reduce((sum, entry) => sum + (entry.price ?? 0), 0);
    const uncharged = unchargedIn(event.usage!);
    if (!price && !uncharged) return;
    const ruled = event.usage!.find((entry) => entry.rule !== undefined);
    if (ruled) await ensurePlan(ctx, ruled.at);
    await charge(ctx, price, uncharged);
  },
});
