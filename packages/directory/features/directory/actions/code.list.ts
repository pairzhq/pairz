/**
 * `code.list` `{}`: gift codes, newest first, never the codes themselves.
 * Platform staff, for the console (see lib/staff.ts); trusted code too.
 */
import { defineAction } from "pairz";
import type { CreditCode } from "../collections/creditCode.ts";
import { shown } from "../lib/codes.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Gift codes, newest first",
  record: false,
  allow: atDirectory,
  run: async (ctx, _input: Record<string, never>) => {
    await staffCaller(ctx);
    const codes = await ctx.db.collection<CreditCode>("creditCode").find({}, {
      sort: { at: -1 },
      limit: 200,
    });
    return { codes: codes.map(shown) };
  },
});
