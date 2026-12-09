/**
 * `tiers.order` `{ tiers }`: the org's tiers in the order it wants them,
 * lowest first, each once: where a cap stops. By its owners and admins, in
 * person.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { runsOrg, templates } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";

export default defineAction({
  description: "Puts the org's tiers in order, lowest first",
  transaction: true,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxItems 64 */
    tiers: string[];
  }) => {
    await runsOrg(ctx, "change its tiers");
    const { tiers } = await orgTiersOf(ctx.as());
    const names = Object.keys(tiers);
    if (
      input.tiers.length !== names.length || names.some((name) => !input.tiers.includes(name))
    ) throw invalid("Put each of the org's tiers in the order, once.");
    const at = new Date().toISOString();
    for (const [i, name] of input.tiers.entries()) {
      await templates(ctx).updateOne(
        { _id: name },
        { $set: { order: i + 1, at } },
        { upsert: true },
      );
    }
    return { tiers: input.tiers };
  },
});
