/**
 * Invitations' links: where in the page's address one carries its token,
 * and the invitation a token is, while it works (`email.invitation` and
 * `email.accept` look it up by its seal: see codes.ts).
 */
import { type Context, failure } from "../../../runtime/mod.ts";
import type { Code } from "../collections/email_code.ts";
import { sealsOf, tokenText } from "./codes.ts";
import { linksFor } from "./settings.ts";

/** Where in the page's address a link carries its token. */
export const INVITE_FRAGMENT = "email-invite";

const EXPIRED = "This link has expired or has been used. Ask for a new one, or choose a " +
  'password with "Forgot your password?".';

/** The invitation a token is, while it works: else refused, saying so to anyone. */
export async function invitationOf(ctx: Context, token: string): Promise<Code> {
  const found = await ctx.as().db.collection<Code>("email_code").findOne({
    _id: { $in: await sealsOf(linksFor(ctx), tokenText(token)) },
    purpose: "invite",
    expires: { $gt: new Date().toISOString() },
  });
  if (!found) throw failure("invalid", EXPIRED, { public: true });
  return found;
}
