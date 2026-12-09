/**
 * `billing.grant`: gives the org credits (a gift), or takes some away, by
 * platform staff, in person. Recorded, so the log keeps who did what.
 */
import { defineAction, inPerson, invalid } from "pairz";
import type { Credit } from "../collections/credit.ts";
import { by, staffOnly } from "../lib/manage.ts";
import { ensurePlan, forget } from "../lib/standing.ts";

export default defineAction({
  description: "Gives the org credits, or takes some away",
  allow: inPerson,
  run: async (ctx, input: {
    amount: number;
    /** @minLength 1 */
    reason: string;
    // A day: `YYYY-MM-DD`.
    /** @pattern ^\d{4}-\d{2}-\d{2}$ */
    expires?: string;
  }) => {
    staffOnly(ctx);
    if (!input.amount) throw invalid("Say how much.");
    const now = new Date().toISOString();
    await ensurePlan(ctx, now);
    const id = await ctx.as().db.collection<Credit>("credit").insertOne({
      _id: `grant:${crypto.randomUUID()}`,
      kind: input.amount > 0 ? "gift" : "adjustment",
      amount: input.amount,
      at: now,
      reason: input.reason,
      ...(input.expires ? { expires: input.expires } : {}),
      ...(by(ctx) ? { by: by(ctx)! } : {}),
    });
    await forget(ctx);
    return { credit: id.insertedId };
  },
});
