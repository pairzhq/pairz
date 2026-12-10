/**
 * `org.suspend` `{ org, suspended }`: suspends an org (nobody but staff goes
 * in) or lifts it, at once. Platform staff, from the console (see
 * lib/staff.ts); trusted code too. No such org: `not_found`.
 */
import { defineAction, failure } from "pairz";
import { forget } from "../lib/state.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Suspends an org (nobody but staff goes in) or lifts it",
  allow: atDirectory,
  run: async (ctx, input: { org: string; suspended: boolean }) => {
    await staffCaller(ctx);
    const { matchedCount } = await ctx.db.collection("org").updateOne({ _id: input.org }, {
      ...(input.suspended ? { $set: { suspended: true } } : { $unset: { suspended: "" } }),
    });
    if (!matchedCount) throw failure("not_found", "No such org", { public: true });
    // What the directory keeps of it here goes, so nobody else goes in from now.
    forget(ctx.resources, { org: input.org });
    return { suspended: input.suspended };
  },
});
