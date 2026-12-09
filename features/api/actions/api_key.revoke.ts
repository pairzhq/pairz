/**
 * `api_key.revoke`: its person, or a manager of its space, revokes a key (by
 * its id, as `api_key.mine` and the space's members list it): its secret
 * proves nobody from then on, its membership goes, and its connections
 * close.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { may } from "../../access/spaces/contract.ts";
import type { ApiKey } from "../collections/api_key.ts";
import { endKey } from "../lib/end.ts";

export default defineAction({
  description: "Revokes a developer key: one of yours, or one in a space you manage",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    key: string;
  }) => {
    // Read as them: only a key in a space they read is one they know of.
    const found = await ctx.db.collection<ApiKey>("api_key").findOne({ _id: input.key });
    if (!found) return { revoked: 0 };
    if (found.person !== ctx.actor!.id && !await may(ctx, "manage", found.in)) {
      throw forbidden("Only whoever made a key, or a manager of its space, revokes it.");
    }
    await endKey(ctx, found);
    return { revoked: 1 };
  },
});
