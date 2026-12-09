/**
 * `org.delete` `{ org }`: forgets an org: it, who belonged, its invitations
 * and hosts. Platform staff, from the console (see lib/staff.ts), drop its
 * rows first (the app's `operations.drop`, the org closed): nothing of it is
 * kept. Trusted code drops them apart. The console asks for the org's exact
 * name before it calls.
 */
import { defineAction } from "pairz";
import { dropRows } from "../lib/console.ts";
import { forget } from "../lib/state.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description:
    "Forgets an org: it, who belonged, its invitations and hosts (its rows are dropped apart)",
  allow: atDirectory,
  run: async (ctx, input: { org: string }) => {
    if (await staffCaller(ctx)) await dropRows(ctx, input.org);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("membership").deleteMany({ org: input.org });
      await tx.db.collection("invite").deleteMany({ org: input.org });
      await tx.db.collection("orgHost").deleteMany({ org: input.org });
      await tx.db.collection("org").deleteOne({ _id: input.org });
    });
    forget(ctx.resources, { org: input.org });
    return { deleted: input.org };
  },
});
