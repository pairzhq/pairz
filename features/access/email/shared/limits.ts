/**
 * Email sign-in's limits (see password sign-in's lib/limits.ts, which its
 * contract shares): counted by address in `email_rate`, with messages sent
 * to an address an hour (`sends`) besides tries.
 */
import type { Context } from "../../../../runtime/mod.ts";
import { type Asker, type Counting, SAID, take } from "../../../password-sign-in/contract.ts";
import { signInOf } from "./settings.ts";

/** Email sign-in's counting: by address. */
export const byEmail = (ctx: Context): Counting => ({
  collection: "email_rate",
  limits: signInOf(ctx).limits,
  said: SAID,
});

/** A message asked for: the caller's, and the address's (of `sends` an hour). */
export async function aSend(ctx: Context, asker: Asker, now = Date.now()): Promise<void> {
  const counting = byEmail(ctx);
  if (asker.address) await take(ctx, counting, "address", asker.address, now);
  if (asker.account) await take(ctx, counting, "sends", asker.account, now);
}
