/**
 * `tiers.restore` `{ tier }`: one of the app's tiers back as the app has it, in
 * the place the org gave it. By its owners and admins, in person.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { runsOrg, templates } from "../lib/choices.ts";
import { appTiersOf } from "../lib/tiers.ts";

export default defineAction({
  description: "Puts one of the app's tiers back as the app has it",
  allow: inPerson,
  run: async (ctx, input: { tier: string }) => {
    await runsOrg(ctx, "change its tiers");
    if (!appTiersOf(ctx)[input.tier]) {
      throw invalid(`"${input.tier}" isn't one of the app's tiers.`);
    }
    // As the app has it, in the place the org gave it.
    const order = (await templates(ctx).findOne({ _id: input.tier }))?.order;
    if (order === undefined) await templates(ctx).deleteOne({ _id: input.tier });
    else {
      await templates(ctx).replaceOne({ _id: input.tier }, {
        _id: input.tier,
        order,
        at: new Date().toISOString(),
      });
    }
    return { tier: input.tier };
  },
});
