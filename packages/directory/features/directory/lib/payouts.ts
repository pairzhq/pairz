/**
 * What partners are owed, and paying it.
 *
 * **Owed is always worked out,** never kept: what each payment of a partner's orgs gave it (the
 * share on the payment, in the org's own rows), over every org it brought, less what it was
 * already paid. The directory can't read an org's rows, so the app adds them up
 * (`operations.shares`), a schema at a time: only the orgs the directory has there, so an org's
 * rows left behind by a move never count twice.
 *
 * - **Held:** a share isn't due until its payment is `hold` days old, so most refunds come first.
 *   One that comes later is due at once, and comes off the next payout; a partner that owes more
 *   than it's due carries it over.
 * - **A month's payout** is what was due as the month (UTC) began, less what was paid since: the
 *   same figures all month, but for refunds. Staff approve exactly those (`payout.approve`):
 *   changed since they were shown, they're asked again. Nothing is paid before.
 * - **Once:** a payout's id is its partner and month, which is also the key its provider gets, so
 *   asking twice pays once. One that failed or came back counts as not paid, so it's in what the
 *   next month pays.
 *
 * Money goes out through a `payouts` adapter (`PayoutAdapter`; Stripe's is `stripePayouts`, in
 * `@pairz/billing`). Without one, staff pay outside the app and say so (`payout.settle`).
 */
import { type Context, failure, type ReadContext } from "pairz";
import type { ClosedOrg } from "../collections/closedOrg.ts";
import type { Org } from "../collections/org.ts";
import type { Partner } from "../collections/partner.ts";
import type { PartnerPayout } from "../collections/partnerPayout.ts";
import { type PayoutSettings, settingsOf } from "./settings.ts";

const DAY = 86400_000;

/** How long a payout that got no clear answer is sent again under its key: Stripe forgets at 30. */
const RESEND_DAYS = 25;
/** How long one that was paid is still asked about: a bank may send it back days later. */
const WATCH_DAYS = 30;

/** What an org's payments gave a partner, in dollars, as the app adds them up. */
export type OrgShares = {
  org: string;
  partner: string;
  /** From a test mode: no real money. */
  sandbox?: true;
  /** Of payments before the moment asked about (their refunds taken off), and of all of them. */
  due: number;
  total: number;
};

/** How an app adds up what orgs' payments gave their partners: those of one schema, at once. */
export type ReadShares = (
  ask: { schema: string; orgs: string[]; before: string },
) => Promise<OrgShares[]>;

/** What a provider says of a payout: its own id for it, and where it is. */
export type PayoutSaid = {
  id: string;
  /** `failed`: it never went; `returned`: it went, and came back. */
  state: "sending" | "paid" | "failed" | "returned";
  why?: string;
};

/** What an adapter is given: the app's settings, where its own are, and how to call out. */
export type PayoutUse = { resources: ReadContext["resources"]; fetch: typeof fetch };

/** What an adapter throws when a payout can't be made to this payee: nothing went, nor will it. */
export const payoutRefused = (why: string): Error =>
  Object.assign(new Error(why), { refused: true });

/**
 * One way money goes out: a `payouts` adapter, by name (`directory.payouts.adapter`). Bank details
 * are typed on the provider's own page (`form`): all the app keeps is the payee's account there.
 */
export type PayoutAdapter = {
  /** Makes the payee known to the provider: its account there. The same `key`, the same account. */
  payee(
    who: { key: string; name: string; email: string; country: string; kind: PayeeKind },
    use: PayoutUse,
  ): Promise<{ account: string }>;
  /** The provider's page where the payee says where it's paid; `back`: where in the app it ends. */
  form(ask: { account: string; back: string }, use: PayoutUse): Promise<{ url: string }>;
  /** Where the payee is paid now (what `send` takes as `to`), or nothing until it can be. */
  ready(account: string, use: PayoutUse): Promise<{ to: string } | null>;
  /**
   * Sends it. The same `key` again sends nothing more, and says how it stands. Throws
   * `payoutRefused` when it can't be made; anything else thrown is tried again, under its key.
   */
  send(
    payout: { key: string; account: string; to: string; cents: number; note: string },
    use: PayoutUse,
  ): Promise<PayoutSaid>;
  /** How one stands, by the provider's id. */
  check(id: string, use: PayoutUse): Promise<PayoutSaid>;
};

export type PayeeKind = "individual" | "company";

/** Dollars as whole cents: a part of a cent waits (what adding up many shares leaves isn't one). */
const cents = (usd: number) => Math.floor(usd * 100 + 1e-4);
const usd = (whole: number) => whole / 100;

/** The app's payout settings, when it pays partners and can add up what they're owed. */
export function payoutsOn(ctx: Pick<ReadContext, "resources">) {
  const { payouts, operations } = settingsOf(ctx);
  return payouts && operations?.shares ? { ...payouts, shares: operations.shares } : undefined;
}

/** The same, or a refusal in words. */
export function payoutsOf(ctx: Pick<ReadContext, "resources">) {
  const on = payoutsOn(ctx);
  if (!on) throw failure("unavailable", "This app doesn't pay partners", { public: true });
  return on;
}

/** The adapter the app names, and what it's given; undefined: staff pay by hand. */
export function adapterOf(ctx: Context | ReadContext, set: PayoutSettings) {
  if (!set.adapter) return undefined;
  const adapter = (ctx as Context).adapters.payouts?.[set.adapter] as PayoutAdapter | undefined;
  if (!adapter) throw new Error(`directory.payouts: there's no payouts adapter "${set.adapter}"`);
  return { adapter, use: { resources: ctx.resources, fetch: (ctx as Context).fetch } };
}

/** The payouts of the mode the app is in: a test mode's are no real money, nor real ones a test's. */
export const inMode = (set: PayoutSettings) => ({ sandbox: set.live ? { $exists: false } : true });

/** The partner's account at the provider the app pays with now, in the mode it's in. */
export const accountOf = (set: PayoutSettings, payee: Partner["payee"]): string | undefined =>
  payee && payee.adapter === set.adapter && !payee.sandbox === !!set.live
    ? payee.account
    : undefined;

/** This month (UTC), as `YYYY-MM`. */
export const monthOf = (now: number): string => new Date(now).toISOString().slice(0, 7);

/** The first moment that isn't due in a month's payout. */
export const monthDue = (month: string, hold: number): string =>
  new Date(Date.parse(`${month}-01T00:00:00.000Z`) - hold * DAY).toISOString();

/** The first moment that isn't due now. */
export const nowDue = (now: number, hold: number): string =>
  new Date(now - hold * DAY).toISOString();

/** Whether what's from a test mode counts: until the app says it's live, and only it then. */
const counts = (set: PayoutSettings, sandbox: boolean | undefined) => !set.live || !sandbox;

/** Payouts that took, or are taking, money: what they come to is no longer owed. */
const GONE = new Set<PartnerPayout["state"]>(["approved", "sending", "paid"]);

/** Where a partner stands, in dollars. */
export type Standing = {
  /** Due and not paid yet; negative: it owes, and carries that over. */
  pending: number;
  /** Not due yet. */
  held: number;
  /** Paid, or on its way. */
  paid: number;
  /** How many of the orgs it brought gave it something. */
  paying: number;
};

/** What closed orgs had given, as the app's own answer would say it. */
const closedShares = (closed: ClosedOrg[], before: string): OrgShares[] =>
  closed.flatMap(({ _id: org, partner, shares }) =>
    shares.map(({ amount, at, sandbox }) => ({
      org,
      partner,
      ...(sandbox ? { sandbox } : {}),
      due: at < before ? amount : 0,
      total: amount,
    }))
  );

/** What each org gave its partner: the open ones' as the app says, and what closed ones had. */
async function sharesOf(
  ctx: ReadContext,
  before: string,
  only?: string,
): Promise<OrgShares[]> {
  const set = payoutsOf(ctx);
  const partner = only ?? { $exists: true };
  const [orgs, closed] = await Promise.all([
    ctx.db.collection<Org>("org").find({ partner }),
    ctx.db.collection<ClosedOrg>("closedOrg").find(only ? { partner: only } : {}),
  ]);
  const placed = new Map<string, Set<string>>();
  for (const { _id, placement: { schema } } of orgs) {
    placed.set(schema, (placed.get(schema) ?? new Set()).add(_id));
  }
  const open = await Promise.all([...placed].map(async ([schema, ids]) => {
    const said = await set.shares({ schema, orgs: [...ids], before });
    return said.filter((share) => ids.has(share.org));
  }));
  const still = new Set(orgs.map((org) => org._id));
  return [...open.flat(), ...closedShares(closed.filter((org) => !still.has(org._id)), before)]
    .filter((share) => counts(set, share.sandbox));
}

/** Where each partner stands, by its name: those who were owed or paid anything. */
export async function standings(
  ctx: ReadContext,
  before: string,
  only?: string,
): Promise<Map<string, Standing>> {
  const set = payoutsOf(ctx);
  const [shares, payouts] = await Promise.all([
    sharesOf(ctx, before, only),
    ctx.db.collection<PartnerPayout>("partnerPayout").find(only ? { partner: only } : {}),
  ]);
  const sums = new Map<string, { due: number; total: number; orgs: Map<string, number> }>();
  const of = (partner: string) => {
    const sum = sums.get(partner) ?? { due: 0, total: 0, orgs: new Map() };
    sums.set(partner, sum);
    return sum;
  };
  for (const { org, partner, due, total } of shares) {
    const sum = of(partner);
    sum.due += due;
    sum.total += total;
    sum.orgs.set(org, (sum.orgs.get(org) ?? 0) + total);
  }
  const paid = new Map<string, number>();
  for (const payout of payouts) {
    if (!GONE.has(payout.state) || !counts(set, payout.sandbox)) continue;
    of(payout.partner);
    paid.set(payout.partner, (paid.get(payout.partner) ?? 0) + cents(payout.amount));
  }
  return new Map([...sums].map(([partner, { due, total, orgs }]) => {
    const gone = paid.get(partner) ?? 0;
    return [partner, {
      pending: usd(cents(due) - gone),
      held: usd(cents(total) - cents(due)),
      paid: usd(gone),
      paying: [...orgs.values()].filter((gave) => gave > 0).length,
    }];
  }));
}

/** What a month pays each partner, once staff approve it: at least the app's minimum. */
export async function payable(ctx: ReadContext, month: string) {
  const set = payoutsOf(ctx);
  const found = await standings(ctx, monthDue(month, set.hold));
  const least = Math.max(set.minimum ?? 0, 0.01);
  return new Map([...found].map(([partner, standing]) => [partner, {
    ...standing,
    pays: standing.pending >= least ? standing.pending : 0,
  }]));
}

/** A payout's id: its partner and month, once for each; a test mode's apart from real ones. */
export const payoutId = (set: PayoutSettings, partner: string, month: string): string =>
  `${partner}:${month}${set.live ? "" : ":test"}`;

/**
 * What an org about to be deleted had given its partner, kept in its place, because its payments
 * go with it: what was due as this month began, and the rest as if paid now. Written before the
 * rows go and counted only once the org has, so one stopped halfway can be run again.
 */
export async function closeShares(ctx: Context, id: string): Promise<void> {
  const set = payoutsOn(ctx);
  const org = set && await ctx.db.collection<Org>("org").findOne({ _id: id });
  if (!set || !org?.partner) return;
  const before = monthDue(monthOf(Date.now()), set.hold);
  const said = await set.shares({ schema: org.placement.schema, orgs: [id], before });
  // Its rows went already, the last time this was tried: what was kept then stands.
  if (!said.length) return;
  const at = new Date().toISOString();
  const shares = said.flatMap(({ due, total, sandbox }) =>
    [{ amount: due, at: new Date(Date.parse(before) - 1).toISOString() }, {
      amount: Math.round((total - due) * 1e8) / 1e8,
      at,
    }].filter((share) => share.amount).map((share) => ({
      ...share,
      ...(sandbox ? { sandbox } : {}),
    }))
  );
  await ctx.db.collection<ClosedOrg>("closedOrg").updateOne(
    { _id: id },
    { $set: { partner: org.partner, shares, at } },
    { upsert: true },
  );
}

/** Keeps what a provider said of a payout, when it says something new. */
async function heard(ctx: Context, payout: PartnerPayout, said: PayoutSaid): Promise<void> {
  if (said.state === payout.state && said.id === payout.ref) return;
  const now = new Date().toISOString();
  await ctx.db.collection<PartnerPayout>("partnerPayout").updateOne({ _id: payout._id }, {
    $set: {
      state: said.state,
      ref: said.id,
      ...(said.why ? { why: said.why } : {}),
      ...(payout.sent ? {} : { sent: now }),
      heard: now,
    },
    ...(said.why ? {} : { $unset: { why: "" } }),
  });
}

/** Whether a payout staff approved may still be sent under its key. */
const mayResend = (payout: PartnerPayout) => Date.parse(payout.at) > Date.now() - RESEND_DAYS * DAY;

/** Whether staff say what became of a payout, since no provider will. */
export const byHand = (payout: PartnerPayout): boolean =>
  payout.state === "approved" && (!payout.adapter || !mayResend(payout));

/**
 * Sends a payout staff approved, or asks after one that was: whatever's left to do with it. Sent
 * again, it goes under the same key, so its provider pays it once; with no clear answer it stays
 * approved, saying why, and goes again the next day, or when staff say.
 */
export async function follow(ctx: Context, payout: PartnerPayout): Promise<void> {
  const set = payoutsOf(ctx);
  if (!payout.adapter || !payout.account || !payout.to) return;
  // Approved while the app was in a test mode, it's never sent with a live key, nor the other way.
  if (!payout.sandbox !== !!set.live) return;
  const on = adapterOf(ctx, { ...set, adapter: payout.adapter })!;
  if (payout.state === "sending" || payout.state === "paid") {
    if (payout.ref) await heard(ctx, payout, await on.adapter.check(payout.ref, on.use));
    return;
  }
  if (payout.state !== "approved" || !mayResend(payout)) return;
  try {
    const said = await on.adapter.send({
      key: `partner-payout:${payout._id}`,
      account: payout.account,
      to: payout.to,
      cents: cents(payout.amount),
      note: `${payout.partner} ${payout.month}`,
    }, on.use);
    await heard(ctx, payout, said);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    const refused = (error as { refused?: boolean }).refused === true;
    if (!refused) console.error(`payouts: ${payout._id} isn't sent yet:`, why);
    // Sent meanwhile by another call, it's on its way: this one's answer says nothing of it.
    await ctx.db.collection<PartnerPayout>("partnerPayout").updateOne(
      { _id: payout._id, state: "approved" },
      { $set: { why, ...(refused ? { state: "failed" as const } : {}) } },
    );
  }
}

/** The payouts there's something left to ask or do about. */
export const unsettled = async (ctx: ReadContext): Promise<PartnerPayout[]> => {
  const since = new Date(Date.now() - WATCH_DAYS * DAY).toISOString();
  return await ctx.db.collection<PartnerPayout>("partnerPayout").find({
    ...inMode(payoutsOf(ctx)),
    $or: [{ state: { $in: ["approved", "sending"] } }, { state: "paid", sent: { $gte: since } }],
  });
};

/** The partner an org is, or undefined. */
export const partnerIn = async (ctx: ReadContext, org: string): Promise<Partner | undefined> =>
  await ctx.db.collection<Partner>("partner").findOne({ org }) ?? undefined;
