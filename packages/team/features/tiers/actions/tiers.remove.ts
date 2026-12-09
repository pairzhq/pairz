/**
 * `tiers.remove` `{ tier }`: takes one of the app's tiers away from the org, or
 * deletes one it made; not the last. Wherever it was chosen, what's above
 * applies. By its owners and admins, in person.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { runsOrg, templates } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";

export default defineAction({
  description: "Takes one of the app's tiers away from the org, or deletes one it made",
  allow: inPerson,
  run: async (ctx, input: { tier: string }) => {
    await runsOrg(ctx, "change its tiers");
    const { tiers } = await orgTiersOf(ctx.as());
    if (!tiers[input.tier]) throw invalid(`There's no tier "${input.tier}".`);
    if (Object.keys(tiers).length === 1) throw invalid("Keep at least one tier.");
    if (tiers[input.tier].made) await templates(ctx).deleteOne({ _id: input.tier });
    else {
      await templates(ctx).updateOne(
        { _id: input.tier },
        { $set: { off: true, at: new Date().toISOString() } },
        { upsert: true },
      );
    }
    return { removed: input.tier };
  },
});
