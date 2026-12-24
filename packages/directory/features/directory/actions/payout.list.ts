/**
 * `payout.list` `{}`: what this month pays each partner, worked out now, and
 * the payouts there were, newest first. A partner's `pays` is what staff
 * approve, as it is (`payout.approve`); 0 when nothing's due, when that's
 * under the app's minimum, or when the month's payout is made already. `can`
 * says whether there's an account to pay it to. `{ on: false }` where the app
 * pays no partners. Platform staff, for the console (see lib/staff.ts);
 * trusted code too.
 */
import { defineAction } from "pairz";
import type { Partner } from "../collections/partner.ts";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import {
  accountOf,
  adapterOf,
  byHand,
  inMode,
  monthOf,
  payable,
  payoutId,
  payoutsOn,
} from "../lib/payouts.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "What this month pays each partner, and the payouts there were",
  record: false,
  allow: atDirectory,
  run: async (ctx, _input: Record<string, never>) => {
    await staffCaller(ctx);
    const set = payoutsOn(ctx);
    if (!set) return { on: false as const };
    const month = monthOf(Date.now());
    const [owed, partners, payouts] = await Promise.all([
      payable(ctx, month),
      ctx.db.collection<Partner>("partner").find({}, { sort: { at: -1 } }),
      ctx.db.collection<PartnerPayout>("partnerPayout").find(inMode(set), {
        sort: { at: -1 },
        limit: 200,
      }),
    ]);
    const made = new Set(payouts.map((p) => p._id));
    const on = adapterOf(ctx, set);
    const rows = await Promise.all(partners.map(async ({ _id: partner, title, payee }) => {
      const standing = owed.get(partner) ?? { pending: 0, held: 0, paid: 0, paying: 0, pays: 0 };
      const done = made.has(payoutId(set, partner, month));
      const pays = done ? 0 : standing.pays;
      const account = accountOf(set, payee);
      const to = pays && on && account
        ? await on.adapter.ready(account, on.use).catch(() => null)
        : null;
      return { partner, title, ...standing, pays, can: !on || !!to };
    }));
    return {
      on: true as const,
      month,
      hold: set.hold,
      // Nothing is sent when they approve: they pay, and say so.
      ...(on ? {} : { byHand: true as const }),
      ...(set.minimum ? { minimum: set.minimum } : {}),
      ...(set.live ? {} : { sandbox: true }),
      partners: rows,
      payouts: payouts.map((payout) => ({
        partner: payout.partner,
        month: payout.month,
        amount: payout.amount,
        state: payout.state,
        ...(payout.ref ? { ref: payout.ref } : {}),
        ...(payout.why ? { why: payout.why } : {}),
        ...(payout.sandbox ? { sandbox: true } : {}),
        // Staff say what became of it: nobody else will.
        ...(byHand(payout) ? { byHand: true } : {}),
        by: payout.by,
        at: payout.at,
        ...(payout.sent ? { sent: payout.sent } : {}),
      })),
    };
  },
});
