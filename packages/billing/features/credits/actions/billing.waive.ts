/**
 * `billing.waive`: waives the org's usage or seats, for a while or until
 * lifted, or lifts that, by platform staff, in person. Recorded, so the log
 * keeps who did what.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { by, plans, staffOnly } from "../lib/manage.ts";
import { endWaiver, ensurePlan, forget } from "../lib/standing.ts";

export default defineAction({
  description: "Waives the org's usage or seats, or lifts that",
  allow: inPerson,
  run: async (ctx, input: {
    what: "usage" | "seats";
    // To stop waiving it.
    lift?: boolean;
    /** @minLength 1 */
    reason?: string;
    until?: string;
    people?: string[];
  }) => {
    staffOnly(ctx);
    const now = new Date().toISOString();
    const plan = await ensurePlan(ctx, now);
    if (input.lift) {
      if (input.what === "usage") await endWaiver(ctx, plan, now);
      else await plans(ctx).updateOne({ _id: "plan" }, { $unset: { "waived.seats": "" } });
    } else {
      if (!input.reason) throw invalid("Say why it's waived.");
      if (input.until && input.until <= now) throw invalid("That's already past.");
      // Waiving usage again keeps when it began, so all of it is given back when it ends.
      const from = plan.waived?.[input.what]?.from ?? now;
      await plans(ctx).updateOne({ _id: "plan" }, {
        $set: {
          waived: {
            ...plan.waived,
            [input.what]: {
              from,
              reason: input.reason,
              ...(input.until ? { until: input.until } : {}),
              ...(by(ctx) ? { by: by(ctx)! } : {}),
              ...(input.what === "seats" && input.people?.length ? { people: input.people } : {}),
            },
          },
        },
      });
    }
    await forget(ctx);
    return {};
  },
});
