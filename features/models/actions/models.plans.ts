/**
 * `models.plans`: the app's plans, in their order, each with the models it
 * pays for, as people call them ("Claude", "GPT"). See lib/offered.ts.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { type PlanPays, plansPaid } from "../lib/offered.ts";

export default defineAction({
  description: "The app's plans, in their order, each with the models it pays for",
  record: false,
  allow: people,
  run: (ctx): Promise<PlanPays[]> => plansPaid(ctx),
});
