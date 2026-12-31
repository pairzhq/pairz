/**
 * Where an org stands: its plan, credits and spending worked out from what's
 * kept, what's due written, and what's left (`leftOf`), the short form every
 * check reads.
 *
 * `settle` writes what's come due, and only it does: the trial, this period's
 * credits, a waiver that ended. Each has an `_id` of its own, so running it
 * twice changes nothing.
 */
import type { Context } from "pairz";
import type { Credit } from "../collections/credit.ts";
import type { Plan } from "../collections/billingPlan.ts";
import type { Left, Room } from "../collections/billingRoom.ts";
import { type PlanTerms, settingsOf } from "./settings.ts";
import { monthOf, periodOf, round, walk, type Walked } from "./walk.ts";

/** What stands for "no limit" in what's left: taking prices off it never gets near zero. */
export const NO_LIMIT = 1e15;
const PLAN = "plan";
const ROOM = { _id: "room" };

const plans = (ctx: Context) => ctx.as().db.collection<Plan>("billingPlan");
const credits = (ctx: Context) => ctx.as().db.collection<Credit>("credit");
const rooms = (ctx: Context) => ctx.as().db.collection<Room>("billingRoom");

export const planOf = (ctx: Context) => plans(ctx).findOne({ _id: PLAN });

/**
 * A plan's terms for this org. A trial is one a person: the personal org they
 * get once. A team's starts without it, and doesn't gain it by falling back.
 */
export function termsFor(ctx: Context, name: string): PlanTerms | undefined {
  const terms = settingsOf(ctx).plans[name];
  const team = (ctx.resources.org as { kind?: string } | undefined)?.kind === "team";
  if (!terms?.credits?.once || !team) return terms;
  const { once: _once, ...credits } = terms.credits;
  return { ...terms, credits };
}

/**
 * The org's plan, started on the app's first one the first time it's needed.
 * While limits are off, its clock doesn't start (`counting`).
 */
export async function ensurePlan(ctx: Context, now: string): Promise<Plan> {
  const had = await planOf(ctx);
  if (had) return had;
  const set = settingsOf(ctx);
  const plan = {
    _id: PLAN,
    name: set.start,
    terms: termsFor(ctx, set.start) ?? { title: set.start },
    since: now,
    anchor: now,
    channel: "manual",
    ...(set.enforce ? { counting: true } : {}),
    at: now,
  };
  try {
    await plans(ctx).insertOne(plan);
  } catch (error) {
    // Another executor made it just now; else it's that it can't be written from here.
    const found = await planOf(ctx);
    if (found) return found;
    throw error;
  }
  return plan as Plan;
}

/** People who count as seats: the org's, guests apart. An app without org roles has one. */
export const seatsOf = async (ctx: Context, plan: Plan): Promise<number> =>
  plan.seats ??
    await ctx.as().call<number>("org.seats", {}).catch(() => 1);

/** What's been charged by day since `from`, and up to `to` if it says (USD): a use in its very millisecond was in it. */
async function chargedByDay(ctx: Context, from: string, to?: string) {
  const totals = await ctx.as().db.collection("usage").query<
    { key: { day: string }; price?: number }[]
  >("totals", {
    filter: { at: { $gte: from, ...(to ? { $lte: to } : {}) } },
    by: ["day"],
    // What was used isn't asked, only what it came to.
    units: [],
  });
  return Object.fromEntries(totals.map((t) => [t.key.day, t.price ?? 0]));
}

/** What counts of what it was given: from a test mode, not once the app is live. */
const counted = (ctx: Context, history: Credit[]) =>
  settingsOf(ctx).live ? history.filter((c) => !c.sandbox) : history;

/**
 * A usage waiver's end: what it let through is given back, so it doesn't count
 * afterwards. Not what was charged, but what the balance lost by it: credits that
 * would have lapsed anyway aren't given back for good.
 */
export async function endWaiver(ctx: Context, plan: Plan, at: string): Promise<void> {
  const waived = plan.waived?.usage;
  if (!waived) return;
  const history = counted(ctx, await credits(ctx).find({}));
  const spent = await chargedByDay(ctx, plan.since);
  const from = waived.from > plan.since ? waived.from : plan.since;
  const during = await chargedByDay(ctx, from, at);
  const without = Object.fromEntries(
    Object.entries(spent).map(([day, price]) => [day, price - (during[day] ?? 0)]),
  );
  const today = at.slice(0, 10);
  const amount = walk(history, without, today).balance - walk(history, spent, today).balance;
  if (amount > 0) {
    await credits(ctx).insertOne({
      _id: `waived:${waived.from}`,
      kind: "waived",
      amount: round(amount),
      at,
      note: "Usage waived",
      reason: waived.reason,
      ...(waived.by ? { by: waived.by } : {}),
    } as Credit);
  }
  await plans(ctx).updateOne({ _id: PLAN }, { $unset: { "waived.usage": "" } });
}

/** Writes what's come due. */
export async function settle(ctx: Context, now: string): Promise<Plan> {
  let plan = await ensurePlan(ctx, now);
  // Limits have just come on for it: what it used before they did doesn't count.
  if (!plan.counting) {
    await plans(ctx).updateOne({ _id: PLAN }, { $set: { since: now, counting: true } });
    plan = (await planOf(ctx))!;
  }
  const kept = new Set((await credits(ctx).find({})).map((c) => c._id));
  const grant = async (
    doc: { _id: string; kind: Credit["kind"]; amount: number; expires?: string; note?: string },
  ) => {
    if (kept.has(doc._id) || !doc.amount) return;
    kept.add(doc._id);
    await credits(ctx).insertOne({ at: now, ...doc } as Credit);
  };
  const terms = plan.terms.credits;
  if (terms?.once) {
    await grant({ _id: "trial", kind: "trial", amount: terms.once, note: plan.terms.title });
  }
  // A plan a provider collects for gets its credits when a period is paid for (`grantPeriod`).
  const byHand = !plan.channel || plan.channel === "manual";
  if (byHand && (terms?.monthly || terms?.perSeat)) {
    const period = periodOf(plan.anchor, now);
    const id = `plan:${plan.name}:${period.start}`;
    if (!kept.has(id)) {
      const seats = terms.perSeat ? await seatsOf(ctx, plan) : 0;
      await grant({
        _id: id,
        kind: "plan",
        amount: (terms.monthly ?? 0) + (terms.perSeat ?? 0) * seats,
        expires: period.end,
        note: plan.terms.title,
      });
    }
  }
  const until = plan.waived?.usage?.until;
  if (until && until <= now) {
    await endWaiver(ctx, plan, until);
    plan = (await planOf(ctx))!;
  }
  return plan;
}

export type Standing = {
  plan: Plan | null;
  walked: Walked;
  history: Credit[];
  /** Spent this month, and the month's limit (none: no limit). */
  month: { start: string; end: string; spent: number; limit?: number };
  /** What was used this month that nobody was charged for (USD, at cost), where there's a limit. */
  uncharged?: { cost: number; limit: number };
  /** This period, on a plan with periods. */
  period?: { start: string; end: string };
  waivedUsage: boolean;
};

/**
 * The month's limit: what its people chose; none if they chose none; else what
 * its plan starts with, flat and for its seats, so a plan's credits can all be
 * used; else the app's.
 */
async function limitOf(ctx: Context, plan: Plan): Promise<number | undefined> {
  if (plan.budget === null) return undefined;
  if (typeof plan.budget === "number") return plan.budget;
  const { monthly = 0, perSeat = 0 } = plan.terms.budget ?? {};
  if (monthly || perSeat) return monthly + (perSeat && perSeat * await seatsOf(ctx, plan));
  return settingsOf(ctx).budget;
}

/** What was used this month that nobody was charged for, where that has a limit. */
async function unchargedOf(ctx: Context, plan: Plan | null, start: string) {
  const limit = settingsOf(ctx).uncharged?.limit;
  if (limit === undefined) return undefined;
  if (!plan?.counting) return { cost: 0, limit };
  const month = `${start}T00:00:00.000Z`;
  const from = plan.since > month ? plan.since : month;
  const cost = await ctx.as().db.collection("usage").query<number>("uncharged", { from });
  return { cost, limit };
}

/** Where the org stands now, from what's kept. */
export async function standingOf(ctx: Context, now: string): Promise<Standing> {
  const plan = await planOf(ctx);
  const history = counted(ctx, await credits(ctx).find({}, { sort: { at: -1 } }));
  const today = now.slice(0, 10);
  const month = monthOf(now);
  // Not started yet (limits off): nothing has counted.
  const spent = plan?.counting ? await chargedByDay(ctx, plan.since) : {};
  const limit = plan ? await limitOf(ctx, plan) : undefined;
  const uncharged = await unchargedOf(ctx, plan, month.start);
  const usageWaiver = plan?.waived?.usage;
  return {
    plan,
    walked: walk(history, spent, today),
    history,
    month: {
      ...month,
      spent: Object.entries(spent).filter(([day]) => day >= month.start)
        .reduce((sum, [, price]) => sum + price, 0),
      ...(limit !== undefined ? { limit } : {}),
    },
    ...(uncharged ? { uncharged } : {}),
    ...(plan && (plan.terms.credits?.monthly || plan.terms.credits?.perSeat)
      ? { period: periodOf(plan.anchor, now) }
      : {}),
    waivedUsage: !!usageWaiver && (!usageWaiver.until || usageWaiver.until > now),
  };
}

/** The soonest a date changes what's left: what's used till then comes off it as it's saved. */
function untilOf(standing: Standing, now: string): string {
  const days = [
    standing.month.end,
    standing.period?.end,
    ...standing.walked.buckets.map((bucket) => bucket.expires),
  ].filter((day): day is string => !!day).map((day) => `${day}T00:00:00.000Z`);
  const times = [
    ...days,
    standing.plan?.waived?.usage?.until,
  ].filter((at): at is string => !!at);
  return times.sort()[0];
}

/** What's left, from where it stands. */
function leftFrom(ctx: Context, standing: Standing, now: string): Left {
  const { warnAt } = settingsOf(ctx);
  const { limit, spent } = standing.month;
  const granted = standing.walked.buckets.reduce((sum, bucket) => sum + bucket.amount, 0);
  return {
    credits: standing.waivedUsage ? NO_LIMIT : standing.walked.balance,
    budget: limit === undefined ? NO_LIMIT : limit - spent,
    uncharged: standing.uncharged ? standing.uncharged.limit - standing.uncharged.cost : NO_LIMIT,
    ...(limit !== undefined ? { limit, lowBudget: limit * (1 - warnAt) } : {}),
    ...(standing.waivedUsage ? {} : { lowCredits: granted * (1 - warnAt) }),
    until: untilOf(standing, now),
  };
}

/** What's left as last worked out, less what was charged since; none: to be worked out. */
export async function leftOf(ctx: Context): Promise<Left | undefined> {
  const room = await rooms(ctx).findOne(ROOM);
  if (!room?.left) return undefined;
  const { from, credits, budget, uncharged, ...left } = room.left;
  const since = (room.charged ?? 0) - from.charged;
  return {
    ...left,
    credits: credits - since,
    budget: budget - since,
    uncharged: uncharged - ((room.uncharged ?? 0) - from.uncharged),
  };
}

/** Takes what was just charged, and what nobody was charged for, off what's left. */
export const charge = (ctx: Context, price: number, uncharged: number) =>
  rooms(ctx).updateOne(ROOM, { $inc: { charged: price, uncharged } }, { upsert: true });

/** Settles, works out what's left again, and keeps it. */
export async function refresh(ctx: Context, now: string): Promise<Left> {
  await settle(ctx, now);
  // Before what's kept is read: what's charged from here on is taken off what it says.
  const { charged = 0, uncharged = 0 } = await rooms(ctx).findOne(ROOM) ?? {};
  const left = leftFrom(ctx, await standingOf(ctx, now), now);
  await rooms(ctx).updateOne(ROOM, { $set: { left: { ...left, from: { charged, uncharged } } } }, {
    upsert: true,
  });
  return left;
}

/** Something changed what's left: the next check works it out again. */
export const forget = (ctx: Context) => rooms(ctx).updateOne(ROOM, { $unset: { left: "" } });

/** Why an org can't spend: at all, or (`uncharged`) only on what it wouldn't be charged for. */
export type Why = "credits" | "budget" | "uncharged";

export type Verdict<W extends Why = Why> = { ok: true } | { ok: false; why: W; message: string };

/** Yes: the org can spend. */
export const OK: { ok: true } = { ok: true };

const usd = (amount: number) => `$${amount % 1 ? amount.toFixed(2) : amount}`;

/** Where it's changed, as a link where the words are shown as a message. */
const BILLING = "[Billing](/org?tab=billing)";

/** What a check answers for what's left, in the words people see when it stops them. */
export function verdictOf(left: Left): Verdict<"credits" | "budget"> {
  if (left.credits <= 0) {
    return {
      ok: false,
      why: "credits",
      message: `This org is out of credits. Its owners and admins can add more in ${BILLING}.`,
    };
  }
  if (left.budget <= 0) {
    const limit = left.limit !== undefined ? `its ${usd(left.limit)} budget` : "its budget";
    return {
      ok: false,
      why: "budget",
      message:
        `This org has reached ${limit} for the month. Its owners and admins can raise it in ${BILLING}.`,
    };
  }
  return { ok: true };
}

/** "January 1": the day a month's limits start over. */
const resets = (now: string) =>
  new Date(`${monthOf(now).end}T00:00:00.000Z`)
    .toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric" });

/** What a check answers for a use nobody would be charged for, once those have reached their limit. */
export const unchargedVerdict = (left: Left, now: string): Verdict<"uncharged"> =>
  left.uncharged > 0 ? OK : {
    ok: false,
    why: "uncharged",
    message: "This org has reached this month's limit on work it isn't charged for. " +
      `It starts over on ${resets(now)}. Agents that use credits keep working.`,
  };
