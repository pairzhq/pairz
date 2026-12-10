/**
 * How much one account, and one caller, may ask of a sign-in (its
 * resource's `limits`): messages sent to an address an hour (`sends`), tries
 * at an account's password, codes or links in 15 minutes (`tries`), and
 * everything one caller asks in 15 minutes (`address`, by their network
 * address as the route counted it: callers it couldn't tell apart are one,
 * `unknown`). Each is taken before what it limits is done, in one write that
 * counts only while there's room, so tries at once can't pass it; past any,
 * it's refused (`too_many`). A count is taken whether or not the account
 * exists, so the refusal says nothing about that. Password sign-in counts
 * in `password_rate` (by identifier); email sign-in, which takes these from
 * its contract, in `email_rate` (by address). In test mode (`ctx.testMode`:
 * a test server, answering this machine alone) nothing is counted.
 */
import { type Context, failure } from "../../../runtime/mod.ts";
import type { Rate } from "../collections/password_rate.ts";
import { passwordOf } from "./settings.ts";

const HOUR = 3_600_000;
const QUARTER = 900_000;

/** How much, unless the app says. */
export const LIMITS = { sends: 5, tries: 10, address: 30 } as const;

/** What a refusal says, by what was past its limit. */
export const SAID = {
  sends: "We've sent several emails to this address. Wait a while, then try again.",
  tries: "Too many tries for this email. Wait 15 minutes, then try again.",
  address: "Too many tries from here. Wait 15 minutes, then try again.",
} as const;

export type Kind = keyof typeof SAID;

/** Who asks: the account it's about (an email, an identifier), and the caller, as the route counted them. */
export type Asker = { account?: string; address?: string };

/** Where a sign-in counts, how much it lets through, and what it says past it. */
export type Counting = {
  collection: string;
  limits?: { sends?: number; tries?: number; address?: number };
  said: Record<Kind, string>;
};

/** Password sign-in's counting: by identifier. */
export const byIdentifier = (ctx: Context): Counting => ({
  collection: "password_rate",
  limits: passwordOf(ctx).limits,
  said: { ...SAID, tries: "Too many tries for this account. Wait 15 minutes, then try again." },
});

/** Takes one of a counter's room in its window, or refuses (`too_many`) when there's none. */
export async function take(
  ctx: Context,
  counting: Counting,
  kind: Kind,
  whose: string,
  now: number,
): Promise<void> {
  // A test server signs its suite in as often as it runs.
  if (ctx.testMode) return;
  const most = counting.limits?.[kind] ?? LIMITS[kind];
  const window = kind === "sends" ? HOUR : QUARTER;
  const start = Math.floor(now / window) * window;
  const rates = ctx.as().db.collection<Rate>(counting.collection);
  try {
    await rates.updateOne(
      { _id: `${kind}|${whose}@${start}`, count: { $lt: most } },
      { $inc: { count: 1 }, $set: { until: start + window } },
      { upsert: true },
    );
  } catch (error) {
    // Full: the counter is there, past the filter, so the upsert finds its id taken.
    if ((error as { code?: string }).code !== "duplicate_key") throw error;
    throw failure("too_many", counting.said[kind], { public: true });
  }
}

/**
 * A try at a password, a code or a link: the caller's (when the route says
 * who calls: trusted code that calls the Action itself isn't counted by
 * address), and the account's, as the sign-in counts them (`counting`).
 */
export async function aTry(
  ctx: Context,
  asker: Asker,
  counting: Counting,
  now: number = Date.now(),
): Promise<void> {
  if (asker.address) await take(ctx, counting, "address", asker.address, now);
  if (asker.account) await take(ctx, counting, "tries", asker.account, now);
}
