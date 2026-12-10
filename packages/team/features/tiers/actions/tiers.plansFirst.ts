/**
 * `tiers.plansFirst` `{ on }`: whether members' subscriptions are used
 * whenever possible, by the org's owners and admins, in person. Off (the
 * default), a turn runs the tier's models in order, each on the member's
 * plans that run it, then on credits. On, every model on their plans before
 * any on credits, then the tier's `fallbacks` on their plans only.
 */
import { defineAction, inPerson } from "pairz";
import type { ModelChoice } from "../collections/modelChoice.ts";
import { choiceOf, keep, runsOrg } from "../lib/choices.ts";
import { ORG_CHOICE } from "../lib/tiers.ts";

export default defineAction({
  description: "Sets whether members' subscriptions are used whenever possible",
  allow: inPerson,
  run: async (ctx, input: {
    // Every model on a member's plans before any on credits, then the tier's fallbacks.
    on: boolean;
  }) => {
    await runsOrg(ctx, "choose how members' subscriptions are used");
    const before = await choiceOf(ctx, ORG_CHOICE);
    const next = { ...before, _id: ORG_CHOICE, at: new Date().toISOString() } as ModelChoice;
    if (input.on) next.plansFirst = true;
    else delete next.plansFirst;
    await keep(ctx, before, next);
    return { on: input.on };
  },
});
