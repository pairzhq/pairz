/**
 * `tiers.cap` `{ tier?, fixed? }`: what the org's members may use, by its
 * owners and admins, in person: every tier (`tier: null`), tiers up to one
 * (`tier`), or only the org's default (`fixed: true`).
 */
import { defineAction, inPerson, invalid } from "pairz";
import type { ModelChoice } from "../collections/modelChoice.ts";
import { choiceOf, keep, runsOrg } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";
import { ORG_CHOICE } from "../lib/tiers.ts";

export default defineAction({
  description:
    "Sets what the org's members may use: every tier, tiers up to one, or only the default",
  allow: inPerson,
  run: async (ctx, input: {
    // The highest tier they may choose; null: any.
    tier?: string | null;
    // Only the org's default: no space, conversation or person chooses another.
    fixed?: boolean;
  }) => {
    await runsOrg(ctx, "set what members may use");
    const { tiers } = await orgTiersOf(ctx.as());
    const cap = input.fixed ? null : input.tier ?? null;
    if (cap !== null && !tiers[cap]) throw invalid(`There's no tier "${cap}".`);
    const before = await choiceOf(ctx, ORG_CHOICE);
    const next = { ...before, _id: ORG_CHOICE, at: new Date().toISOString() } as ModelChoice;
    delete next.cap;
    delete next.fixed;
    if (input.fixed) next.fixed = true;
    else if (cap) next.cap = cap;
    await keep(ctx, before, next);
    return { cap, fixed: !!input.fixed };
  },
});
