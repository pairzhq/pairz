/**
 * `email.code` `{ email }`: a six-digit code goes to an address someone
 * has (a login, invited or not, or a person a sign-in verified it for), in
 * place of one sent before (the `signin` message); with sign-up on, to any
 * address, whose code then makes an account. The answer is the same
 * whether or not the address has one, and so are the limits. A message
 * that didn't go is refused (`unavailable`, which the page says), and for a
 * while after, every address is refused alike; the code sent before stays
 * good until a new one went.
 *
 * The route passes who calls (`address`) for the limits, and the host the
 * page was served on (`host`) for what the message says. Unrecorded: inputs
 * hold codes, answers sessions.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Person } from "../../identity/contract.ts";
import type { Code } from "../collections/email_code.ts";
import type { Login } from "../collections/email_login.ts";
import { CODE_MINUTES, codeText, newCode, newToken, seal } from "../lib/codes.ts";
import { emailIn } from "../lib/inputs.ts";
import { aSend } from "../lib/limits.ts";
import { deliver, mustSend } from "../lib/mail.ts";
import { linksFor, offered, signInOf } from "../lib/settings.ts";

export default defineAction({
  description:
    "Sends a code to sign in with to an address, if it's someone's (or, with sign-up, anyone's)",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
    // The host the page was served on, as the route saw it: for what's said there.
    /** @maxLength 253 */
    host?: string;
  }) => {
    offered(ctx);
    const email = emailIn(input.email);
    await aSend(ctx, { account: email, address: input.address });
    mustSend(ctx);
    const db = ctx.as().db;
    const known = await db.collection<Login>("email_login").findOne({ _id: email }) ??
      await db.collection<Person>("person").findOne({ email });
    if (!known && signInOf(ctx).signUp === false) return { email };
    const codes = db.collection<Code>("email_code");
    const now = Date.now();
    const code = newCode();
    const expires = new Date(now + CODE_MINUTES * 60_000).toISOString();
    const id = newToken(16);
    await codes.insertOne({
      _id: id,
      email,
      purpose: "signin",
      hash: await seal(linksFor(ctx), codeText("signin", email, code)),
      tries: 0,
      expires,
      until: expires,
      at: new Date(now).toISOString(),
    });
    // The one sent before stays good until this one went.
    try {
      await deliver(ctx, "signin", email, { code }, input.host);
    } catch (error) {
      await codes.deleteOne({ _id: id });
      throw error;
    }
    await codes.deleteMany({ email, purpose: "signin", _id: { $ne: id } });
    return { email };
  },
});
