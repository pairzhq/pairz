/**
 * `pluginVersion.withdraw` `{ hash }`: takes back the approval of an exact
 * version: from now it isn't approved, for any org that asks. An org that
 * installed it finds out as it asks again: telling each is the app's, whose
 * stores know which did. Platform staff, from the console (see lib/staff.ts);
 * trusted code too. None standing by that hash: `not_found`.
 */
import { defineAction, failure } from "pairz";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Takes back the approval of an exact version of a plugin",
  allow: atDirectory,
  run: async (ctx, input: { hash: string }) => {
    const withdrawnBy = await staffCaller(ctx) ?? "system";
    const { matchedCount } = await ctx.db.collection("pluginVersion").updateOne(
      { _id: input.hash, withdrawn: { $exists: false } },
      { $set: { withdrawnBy, withdrawn: new Date().toISOString() } },
    );
    if (!matchedCount) throw failure("not_found", "No such approval", { public: true });
    return {};
  },
});
