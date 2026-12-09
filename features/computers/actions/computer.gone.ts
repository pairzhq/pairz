/** A computer went: offline, as of now, at every desk it has. */
import { defineAction } from "../../../runtime/mod.ts";
import { mirror } from "../lib/desks.ts";

export default defineAction({
  // Open: fields besides `id` pass, as they always have.
  run: async (ctx, input: { id: string; [field: string]: unknown }) => {
    const now = { online: false, seen: new Date().toISOString() };
    await ctx.db.collection("computer").updateOne({ _id: input.id }, { $set: now });
    await mirror(ctx, input.id, now);
    return null;
  },
});
