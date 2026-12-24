/**
 * `org.delete` `{ org, confirm? }`: forgets an org: it, who belonged, its
 * invitations and hosts; a partner's link ends with its org, the orgs it
 * brought keeping whose they are. What a partner had from its payments is
 * kept (`closedOrg`), since they go with it. Platform staff, from the console (see
 * lib/staff.ts), drop its rows first (the app's `operations.drop`, the org
 * closed): nothing of it is kept, so they type its exact name (`confirm`),
 * and any other is refused. Trusted code drops them apart, after this.
 */
import { defineAction } from "pairz";
import { dropRows } from "../lib/console.ts";
import { closeShares } from "../lib/payouts.ts";
import { forget } from "../lib/state.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description:
    "Forgets an org: it, who belonged, its invitations and hosts (its rows are dropped apart)",
  allow: atDirectory,
  run: async (ctx, input: {
    org: string;
    // Its name, as staff typed it to confirm: staff's must be it, exactly.
    confirm?: string;
  }) => {
    if (await staffCaller(ctx)) await dropRows(ctx, input.org, input.confirm);
    else await closeShares(ctx, input.org);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("membership").deleteMany({ org: input.org });
      await tx.db.collection("invite").deleteMany({ org: input.org });
      await tx.db.collection("orgHost").deleteMany({ org: input.org });
      await tx.db.collection("partner").updateMany(
        { org: input.org, ended: { $exists: false } },
        { $set: { ended: new Date().toISOString() } },
      );
      await tx.db.collection("org").deleteOne({ _id: input.org });
    });
    forget(ctx.resources, { org: input.org });
    return { deleted: input.org };
  },
});
