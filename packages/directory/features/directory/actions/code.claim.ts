/**
 * `code.claim` `{ code, org, person }`: its credits, for that org. Claimed
 * already by the same org, it answers the same, so a grant that failed can be
 * tried again; by another, it's refused. The system's: orgs ask through their
 * `directory` resource. Unrecorded, so a code is in no event.
 */
import { defineAction, failure } from "pairz";
import type { CreditCode } from "../collections/creditCode.ts";
import { hashOf } from "../lib/codes.ts";

export default defineAction({
  description: "Claims a gift code for an org",
  record: false,
  run: async (ctx, input: { code: string; org: string; person: string }) => {
    const codes = ctx.db.collection<CreditCode>("creditCode");
    const _id = await hashOf(input.code);
    const invalidCode = () =>
      failure("invalid_code", "That code isn't valid. Check it and try again.");
    const answer = (doc: CreditCode) => ({
      id: _id.slice(0, 16),
      amount: doc.amount,
      ...(doc.expires ? { expires: doc.expires } : {}),
      ...(doc.note ? { note: doc.note } : {}),
    });
    const doc = await codes.findOne({ _id });
    if (!doc || doc.revoked) throw invalidCode();
    if (doc.org === input.org) return answer(doc);
    if (doc.org) throw failure("used_code", "That code has already been used.");
    const now = new Date().toISOString();
    if (doc.until && doc.until <= now) throw failure("expired_code", "That code has expired.");
    // One writer: only one claim finds it unclaimed.
    const { modifiedCount } = await codes.updateOne(
      { _id, org: { $exists: false }, revoked: { $exists: false } },
      { $set: { org: input.org, person: input.person, claimed: now } },
    );
    if (modifiedCount) return answer(doc);
    const now2 = await codes.findOne({ _id });
    if (now2?.org === input.org) return answer(now2);
    throw failure("used_code", "That code has already been used.");
  },
});
