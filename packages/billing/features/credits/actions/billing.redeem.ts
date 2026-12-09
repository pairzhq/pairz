/**
 * `billing.redeem`: adds a gift code's credits to the org, by its owners and
 * admins, in person, claiming it from the directory (its `directory`
 * resource).
 */
import { defineAction, failure, inPerson } from "pairz";
import type { Credit } from "../collections/credit.ts";
import { by, runsIt } from "../lib/manage.ts";
import { ensurePlan, forget } from "../lib/standing.ts";

/** How an org claims a code from the directory (its `directory` resource). */
type Claiming = {
  claimCode?(code: string, person: string): Promise<{
    id: string;
    amount: number;
    expires?: string;
    note?: string;
  }>;
};

export default defineAction({
  description: "Adds a gift code's credits to the org",
  // A code is in no event.
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 80
     */
    code: string;
  }) => {
    await runsIt(ctx);
    const port = ctx.resources.directory as Claiming | undefined;
    if (!port?.claimCode) throw failure("no_codes", "This app doesn't take gift codes.");
    const person = by(ctx) ?? "";
    const claimed = await port.claimCode(input.code, person);
    const now = new Date().toISOString();
    await ensurePlan(ctx, now);
    // Claiming again for this org is the same code: the same `_id`, so it lands once.
    await ctx.as().db.collection<Credit>("credit").insertOne({
      _id: `gift:${claimed.id}`,
      kind: "gift",
      amount: claimed.amount,
      at: now,
      ...(claimed.expires ? { expires: claimed.expires } : {}),
      ...(claimed.note ? { note: claimed.note } : {}),
      ...(person ? { by: person } : {}),
    });
    await forget(ctx);
    return { amount: claimed.amount, ...(claimed.expires ? { expires: claimed.expires } : {}) };
  },
});
