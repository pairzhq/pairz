/**
 * `code.create` `{ amount, expires?, until?, note?, by }`: a new gift code,
 * shown this once. Platform staff, from the console (see lib/staff.ts): it's
 * theirs (`by`), whatever `by` says; trusted code says whose. Unrecorded, so
 * a code is in no event.
 */
import { defineAction } from "pairz";
import type { CreditCode } from "../collections/creditCode.ts";
import { hashOf, newCode } from "../lib/codes.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Makes a gift code of credits; it's shown this once",
  record: false,
  allow: atDirectory,
  run: async (ctx, input: {
    /** @exclusiveMinimum 0 */
    amount: number;
    /** @pattern ^\d{4}-\d{2}-\d{2}$ */
    expires?: string;
    until?: string;
    /** @maxLength 200 */
    note?: string;
    by: string;
  }) => {
    const by = await staffCaller(ctx) ?? input.by;
    const code = newCode();
    const _id = await hashOf(code);
    await ctx.db.collection<CreditCode>("creditCode").insertOne({
      _id,
      ...input,
      by,
      at: new Date().toISOString(),
    } as CreditCode);
    return { code, id: _id };
  },
});
