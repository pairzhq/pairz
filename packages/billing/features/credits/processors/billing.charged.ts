/**
 * `billing.charged`: hears what each saved event charged for (the entries it
 * carries with a price), and takes it off what the org can still spend, kept
 * in memory (collections/billingRoom.ts). What's given back by a correction
 * goes back on.
 */
import { defineProcessor, type Event } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { charge } from "../lib/standing.ts";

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
    if (price) await charge(ctx, price);
  },
});
