/** `billing.plan` `{}`: the org's plan, started if it hasn't one. */
import { defineAction } from "pairz";
import { ensurePlan } from "../lib/standing.ts";

export default defineAction({
  description: "The org's plan, started if it hasn't one",
  record: false,
  run: (ctx, _input: Record<string, never>) => ensurePlan(ctx, new Date().toISOString()),
});
