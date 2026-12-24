/**
 * A partner's share of what an org pays, for an org a partner's link brought (its `directory`
 * resource says which, and on what terms). It's worked out as each payment is kept, in dollars,
 * and stays on it: new terms change only the payments after them, and a refund takes back the same
 * part of the share its payment had. Only money paid has one: credits given by hand, by a gift
 * code or for a referral are no payment.
 *
 * What partners are owed is always these added up (`sharesBy`), over every org, less what they
 * were paid, by the directory (`@pairz/directory`'s payouts). Nothing keeps the sum.
 */
import type { Context, Pipeline, TransactionScope } from "pairz";
import type { Payment, Share } from "../collections/payment.ts";
import type { PaymentFact } from "./apply.ts";

/** USD to a millionth of a cent. */
export const round = (usd: number) => Math.round(usd * 1e8) / 1e8;

type Terms = { percent: number; keep?: number };
/** What the directory says of the partner whose link brought this org. */
type Partner = { name: string; terms: Terms };
type Brought = { partner?(): Promise<Partner | null> };

/** The partner that brought the org, as it stands now, or null. */
export const partnerOf = async (ctx: Context): Promise<Partner | null> =>
  await (ctx.resources.directory as Brought | undefined)?.partner?.() ?? null;

/**
 * The share a payment kept now has, or nothing: it's nobody's, or it isn't money paid. `partner`:
 * who brought the org, asked before (`partnerOf`).
 */
export async function shareOf(
  db: TransactionScope["db"],
  fact: PaymentFact,
  at: string,
  partner: Partner | null,
): Promise<Share | undefined> {
  if (fact.of) {
    const payment = await db.collection<Payment>("payment").findOne({ _id: fact.of });
    // News comes out of order: the provider says this again, by when its payment is here.
    if (!payment && partner) {
      throw new Error(`${fact.of} isn't kept yet, so what of its share goes back isn't known`);
    }
    return payment?.share && fact.part !== undefined
      ? { ...payment.share, amount: round(payment.share.amount * fact.part) }
      : undefined;
  }
  if (fact.purpose === "refund" || !(fact.amount > 0)) return undefined;
  const rate = fact.rate ?? (fact.currency === "usd" ? 1 : undefined);
  if (!partner) return undefined;
  if (rate === undefined) {
    // The money is in, and what it bought too: only the share is lost, so somebody should know.
    console.error(
      `billing: ${partner.name} gets no share of ${fact.channel}:${fact.ref}: its ` +
        `${fact.currency} has no rate to the dollar`,
    );
    return undefined;
  }
  const { name, terms: { percent, keep = 0 } } = partner;
  return {
    partner: name,
    percent,
    ...(keep ? { keep } : {}),
    amount: round(Math.max(fact.amount * rate - keep, 0) * percent / 100),
    at,
  };
}

/** What an org's payments of a day gave a partner, in dollars, refunds of them taken off. */
export type OrgShares = {
  org: string;
  partner: string;
  /** From a test mode: no real money. */
  sandbox?: true;
  /** `YYYY-MM-DD` (UTC): when they were paid. */
  day: string;
  amount: number;
};

/** Reads payments with a pipeline: those of one org, or of many at once, each row with its org. */
type ReadPayments = (
  pipeline: Pipeline,
) => Promise<{ org: string; row: Record<string, unknown> }[]>;

/**
 * What orgs' payments gave their partners, by day, however the app reads many orgs at once (with
 * PostgreSQL, `aggregateTenants`).
 */
export async function sharesBy(read: ReadPayments): Promise<OrgShares[]> {
  const found = await read([{ $match: { "share.at": { $exists: true } } }, {
    $group: {
      _id: {
        partner: "$share.partner",
        sandbox: "$sandbox",
        day: { $substr: ["$share.at", 0, 10] },
      },
      amount: { $sum: "$share.amount" },
    },
  }]);
  return found.map(({ org, row }) => {
    const { partner, sandbox, day } = row._id as {
      partner: string;
      sandbox: boolean | null;
      day: string;
    };
    const amount = round(Number(row.amount));
    return { org, partner, ...(sandbox ? { sandbox: true as const } : {}), day, amount };
  });
}
