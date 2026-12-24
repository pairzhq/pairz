/**
 * `usage.correct` `{ entry, price?, cost?, reason? }`: puts right what one
 * use was charged, or cost, by platform staff or the system. A refund is one,
 * with no `price` said: 0. The use stays as it was recorded: the difference
 * is an entry of its own, on a `usage.corrected` event, tagged as the use is,
 * so every total it's in follows, on the day it's corrected. One use is
 * corrected once: asked again, it answers what was done and does nothing.
 */
import {
  type Actor,
  defineAction,
  failure,
  forbidden,
  inPerson,
  invalid,
} from "../../../runtime/mod.ts";
import type { UsageRecord } from "../collections/usage.ts";
import { round } from "../lib/rate.ts";

const isStaff = (actor: Actor | undefined) =>
  !actor || actor.kind === "system" || actor.staff === true;

export default defineAction({
  description: "Puts right what one use was charged or cost (a refund: charged nothing), once",
  allow: inPerson,
  run: async (ctx, input: {
    // The use's `_id`, as `usage` reads it.
    /** @minLength 1 */
    entry: string;
    // What it should have been charged (USD): nothing, unless said.
    /** @minimum 0 */
    price?: number;
    // What it really cost (USD): as recorded, unless said.
    /** @minimum 0 */
    cost?: number;
    /** @maxLength 500 */
    reason?: string;
  }): Promise<{ price: number; cost: number; done: boolean }> => {
    if (!isStaff(ctx.actor)) throw forbidden("Only platform staff correct what was used.");
    const usage = ctx.as().db.collection<UsageRecord>("usage");
    const was = await usage.findOne({ _id: input.entry });
    if (!was) throw failure("not_found", "No such use.", { public: true });
    if (was.corrects) throw invalid("That's a correction itself: correct the use it's of.");
    // Named by the use: asked twice at once, it's still one.
    const id = `corrects:${input.entry}`;
    // What it comes to now: older adjustments (a rate changed later) correct it too. All are from
    // after it was made, and only what's since then is read.
    const corrected = await usage.find({ corrects: input.entry, at: { $gte: was.at } });
    const done = corrected.find((entry) => entry.event === id);
    if (done) return { price: done.price ?? 0, cost: done.cost ?? 0, done: false };
    const now = { price: was.price ?? 0, cost: was.cost ?? 0 };
    for (const entry of corrected) {
      now.price += entry.price ?? 0;
      now.cost += entry.cost ?? 0;
    }
    const price = round((input.price ?? 0) - now.price);
    const cost = round(input.cost === undefined ? 0 : input.cost - now.cost);
    if (!price && !cost) throw failure("unchanged", "That's what it is already.", { public: true });
    await ctx.emit("usage.corrected", {
      entry: input.entry,
      ...(input.reason ? { reason: input.reason } : {}),
    }, {
      id,
      usage: [{
        type: was.type,
        subject: was.subject,
        quantities: {},
        ...(was.tags ? { tags: was.tags } : {}),
        price,
        cost,
        rated: { price: "correction", cost: "correction" },
        corrects: input.entry,
      }],
    });
    // Asked at the same moment with other amounts, one of them is what's kept.
    const kept = await usage.findOne({ _id: `${id}#0` });
    return {
      price: kept?.price ?? 0,
      cost: kept?.cost ?? 0,
      done: kept?.price === price && kept?.cost === cost,
    };
  },
});
