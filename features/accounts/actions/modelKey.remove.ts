/**
 * `modelKey.remove` `{ provider }`: an org's key for a model provider taken
 * out, by its owners and admins; with `mine`, the person's own.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { keysOf, ownId, runs } from "../lib/model-keys.ts";

export default defineAction({
  description: "Removes a key for a model provider: the org's, or your own (`mine`)",
  record: false,
  allow: inPerson,
  run: async (ctx, input: { provider: string; mine?: boolean }) => {
    if (input.mine) {
      await keysOf(ctx).deleteOne({ _id: ownId(ctx.actor!.id, input.provider) });
      return { removed: true };
    }
    if (!await runs(ctx)) throw forbidden("Only the org's owners and admins change its keys.");
    await keysOf(ctx).deleteOne({ _id: input.provider });
    return { removed: true };
  },
});
