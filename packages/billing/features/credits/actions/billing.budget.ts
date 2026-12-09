/**
 * `billing.budget`: sets the org's limit for a month (USD), or removes it
 * (`null`), by its owners and admins, in person.
 */
import { defineAction, inPerson } from "pairz";
import { plans, runsIt } from "../lib/manage.ts";
import { ensurePlan, forget } from "../lib/standing.ts";

export default defineAction({
  description: "Sets the org's limit for a month, or removes it",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minimum 0 */
    usd: number | null;
  }) => {
    await runsIt(ctx);
    await ensurePlan(ctx, new Date().toISOString());
    await plans(ctx).updateOne({ _id: "plan" }, { $set: { budget: input.usd } });
    await forget(ctx);
    return { budget: input.usd };
  },
});
