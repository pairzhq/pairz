/**
 * `billing.apply`: for trusted code, what a payment provider says (a payment,
 * or a plan changed), called with the provider's own id for it
 * (`{ id: "stripe:evt_…" }`), so the same news twice answers from the log.
 */
import { defineAction } from "pairz";
import {
  changePlan,
  grantPeriod,
  pay,
  type PaymentFact,
  type PeriodFact,
  type PlanFact,
} from "../lib/apply.ts";
import { ensurePlan } from "../lib/standing.ts";

export default defineAction({
  description: "What a payment provider says: a payment, or a plan changed",
  run: async (ctx, input: {
    payment?: Record<string, unknown>;
    plan?: Record<string, unknown>;
    period?: Record<string, unknown>;
  }) => {
    await ensurePlan(ctx, new Date().toISOString());
    if (input.plan) await changePlan(ctx, input.plan as PlanFact);
    if (input.payment) await pay(ctx, input.payment as PaymentFact);
    if (input.period) await grantPeriod(ctx, input.period as PeriodFact);
    return {};
  },
});
