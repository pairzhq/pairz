/**
 * `org.place` `{ org, placement }`: where an org's rows live now. Platform
 * staff, from the console (see lib/staff.ts), move them there first (the
 * app's `operations.move`, the org closed: it opens again there on its next
 * use), and nothing changes when they're there already. Trusted code says
 * where it moved them.
 */
import { defineAction } from "pairz";
import { moveRows } from "../lib/console.ts";
import { forget } from "../lib/state.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Says where an org's rows now live (after they were moved there)",
  allow: atDirectory,
  run: async (ctx, input: { org: string; placement: { schema: string } }) => {
    if (await staffCaller(ctx) && !await moveRows(ctx, input.org, input.placement)) {
      return { placement: input.placement };
    }
    await ctx.db.collection("org").updateOne({ _id: input.org }, {
      $set: { placement: input.placement },
    });
    forget(ctx.resources, { org: input.org });
    return { placement: input.placement };
  },
});
