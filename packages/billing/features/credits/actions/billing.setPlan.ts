/**
 * `billing.setPlan`: puts the org on a plan, or a contract of its own terms,
 * by platform staff, in person. Recorded, so the log keeps who did what.
 */
import { defineAction, inPerson } from "pairz";
import { changePlan, type PlanFact } from "../lib/apply.ts";
import { staffOnly } from "../lib/manage.ts";

export default defineAction({
  description: "Puts the org on a plan, or a contract of its own terms",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    name: string;
    terms?: Record<string, unknown>;
    /**
     * @integer
     * @minimum 0
     */
    seats?: number | null;
    channel?: string;
    note?: string;
  }) => {
    staffOnly(ctx);
    const { note: _note, ...fact } = input;
    // By hand now, whatever collected before: what it said of its payments no longer applies.
    await changePlan(ctx, {
      channel: "manual",
      status: null,
      subscription: null,
      ...fact,
    } as PlanFact);
    return {};
  },
});
