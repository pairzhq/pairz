/**
 * `code.revoke` `{ id }`: takes back a gift code nobody has claimed. Platform
 * staff, from the console (see lib/staff.ts); trusted code too.
 */
import { defineAction, invalid } from "pairz";
import type { CreditCode } from "../collections/creditCode.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Takes back a gift code nobody has claimed",
  record: false,
  allow: atDirectory,
  run: async (ctx, input: { id: string }) => {
    await staffCaller(ctx);
    const { modifiedCount } = await ctx.db.collection<CreditCode>("creditCode").updateOne(
      { _id: input.id, org: { $exists: false } },
      { $set: { revoked: new Date().toISOString() } },
    );
    if (!modifiedCount) throw invalid("It's been claimed, or there's no such code.");
    return {};
  },
});
