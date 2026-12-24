/**
 * `partner.end` `{ partner, ended }`: ends a partner's link (it brings nobody
 * from now) or opens it again. The orgs it brought stay its orgs, on its
 * terms. Platform staff, from the console (see lib/staff.ts); trusted code
 * too. No such partner: `not_found`.
 */
import { defineAction, failure } from "pairz";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Ends a partner's link or opens it again; the orgs it brought stay its orgs",
  allow: atDirectory,
  run: async (ctx, input: { partner: string; ended: boolean }) => {
    await staffCaller(ctx);
    const { matchedCount } = await ctx.db.collection("partner").updateOne({ _id: input.partner }, {
      ...(input.ended
        ? { $set: { ended: new Date().toISOString() } }
        : { $unset: { ended: "" } }),
    });
    if (!matchedCount) throw failure("not_found", "No such partner", { public: true });
    return { ended: input.ended };
  },
});
