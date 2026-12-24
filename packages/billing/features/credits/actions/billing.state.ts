/**
 * `billing.state` `{}`: where the org stands, for the Billing section. Its
 * people see whether work can go on and why not; its owners and admins, the
 * plan, balance, month, what plugins charged in it (`plugins`), credits and
 * payments, and the plans it can move to (`pay.plans`: those for its kind of org that its way of paying sells it
 * now, its own kind's first; `pay.elsewhere`, those only another kind of org
 * can have); platform staff, also the plans there are to set. Where what
 * nobody is charged for has a limit (`uncharged`), those who run the org see
 * how much of it is used, as a share; its dollars are a cost, for staff. With limits
 * off (`enforce`), only staff see anything, and nothing starts. It only reads
 * and settles what's due, so it isn't recorded.
 */
import { defineAction, people } from "pairz";
import { billableSeats } from "../contract.ts";
import type { Payment } from "../collections/payment.ts";
import { chargedByPlugins } from "../lib/charged.ts";
import { settingsOf } from "../lib/settings.ts";
import { offersOf, sight, withoutWhy } from "../lib/state.ts";
import { refresh, seatsOf, standingOf, verdictOf } from "../lib/standing.ts";

/** How much of a limit is used, to the hundredth (1: all of it, and only then). */
const shareOf = ({ cost, limit }: { cost: number; limit: number }) => ({
  share: cost >= limit ? 1 : Math.min(Math.round((cost / limit) * 100) / 100, 0.99),
});

export default defineAction({
  description: "Where the org stands: whether it can spend; its plan and credits for who runs it",
  record: false,
  allow: people,
  run: async (ctx, _input: Record<string, never>) => {
    const { staff, runs } = await sight(ctx);
    const set = settingsOf(ctx);
    const now = new Date().toISOString();
    if (!set.enforce && !staff) return { on: false, runs, staff };
    const room = set.enforce ? await refresh(ctx, now) : undefined;
    const verdict = room ? verdictOf(room) : { ok: true as const };
    if (!runs) return { on: true, runs, staff, ...verdict };
    const s = await standingOf(ctx, now);
    const seats = s.plan ? await seatsOf(ctx, s.plan) : undefined;
    const payments = await ctx.as().db.collection<Payment>("payment").find({}, {
      sort: { at: -1 },
      limit: 50,
    });
    const lowOn = !room
      ? undefined
      : room.lowCredits !== undefined && room.credits < room.lowCredits
      ? "credits"
      : room.lowBudget !== undefined && room.budget < room.lowBudget
      ? "budget"
      : undefined;
    return {
      on: set.enforce,
      runs,
      staff,
      ...verdict,
      low: !!lowOn,
      ...(lowOn ? { lowOn } : {}),
      plan: s.plan && {
        name: s.plan.name,
        terms: s.plan.terms,
        since: s.plan.since,
        channel: s.plan.channel,
        ...(s.plan.status ? { status: s.plan.status } : {}),
        ...(s.plan.customer ? { customer: s.plan.customer } : {}),
        ...(s.plan.subscription ? { subscription: s.plan.subscription } : {}),
        ...(typeof s.plan.seats === "number" ? { fixedSeats: s.plan.seats } : {}),
        ...(s.plan.waived ? { waived: staff ? s.plan.waived : withoutWhy(s.plan.waived) } : {}),
      },
      ...(seats !== undefined ? { seats, billedSeats: billableSeats(s.plan!, seats, now) } : {}),
      ...(s.period ? { period: s.period } : {}),
      balance: s.walked.balance,
      buckets: s.walked.buckets,
      debt: s.walked.debt,
      waived: s.waivedUsage,
      month: s.month,
      ...(s.uncharged
        ? { uncharged: { ...shareOf(s.uncharged), ...(staff ? s.uncharged : {}) } }
        : {}),
      plugins: s.plan ? await chargedByPlugins(ctx, [s.month.start, s.plan.since].sort()[1]) : [],
      // Why it was given, and by whom, for staff; those who run the org, what it is.
      history: s.history.slice(0, 100).map(({ by: who, reason, ...credit }) =>
        staff
          ? {
            ...credit,
            ...(credit.note ?? reason ? { note: credit.note ?? reason } : {}),
            ...(who ? { by: who } : {}),
          }
          : credit
      ),
      // What it was and came to, for who runs the org; what a channel kept, and who, for staff.
      payments: staff ? payments : payments.map((p) => ({
        _id: p._id,
        channel: p.channel,
        ref: p.ref,
        amount: p.amount,
        currency: p.currency,
        purpose: p.purpose,
        ...(p.credits !== undefined ? { credits: p.credits } : {}),
        ...(p.note ? { note: p.note } : {}),
        at: p.at,
      })),
      pay: set.pay
        ? {
          topUps: set.topUps,
          min: set.topUpMin,
          max: set.topUpMax,
          ...await offersOf(ctx, set),
          manage: !!s.plan?.customer,
        }
        : null,
      ...(staff ? { plans: set.plans } : {}),
    };
  },
});
