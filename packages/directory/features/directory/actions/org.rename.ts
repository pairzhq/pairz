/**
 * `org.rename` `{ org, name }`: renames an org. Platform staff, from the
 * console (see lib/staff.ts), and the org's own runtime for its owners
 * (`directoryMember`'s `rename`, as the system). No such org: `not_found`.
 */
import { defineAction, failure } from "pairz";
import { forget } from "../lib/state.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Renames an org",
  allow: atDirectory,
  run: async (ctx, input: {
    org: string;
    /** @minLength 1 */
    name: string;
  }) => {
    await staffCaller(ctx);
    const { matchedCount } = await ctx.db.collection("org").updateOne({ _id: input.org }, {
      $set: { name: input.name },
    });
    if (!matchedCount) throw failure("not_found", "No such org", { public: true });
    forget(ctx.resources, { org: input.org });
    return { name: input.name };
  },
});
