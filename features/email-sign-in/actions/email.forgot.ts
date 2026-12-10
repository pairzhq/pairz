/**
 * `email.forgot` `{ email }`: a six-digit code goes to an address this app
 * knows (it has a login, a sign-up waiting, or someone a sign-in verified
 * it for), in place of one sent before (the `reset` message). The answer is
 * the same whether or not it knows it, and so are the limits, so it says
 * nothing about who has an account: a message that didn't go is logged,
 * not said.
 *
 * The route passes who calls (`address`) for the limits. Unrecorded: inputs
 * hold codes and passwords, and answers sessions.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Person } from "../../identity/contract.ts";
import type { Code } from "../collections/email_code.ts";
import type { Login } from "../collections/email_login.ts";
import { CODE_MINUTES, codeText, newCode, newToken, seal } from "../lib/codes.ts";
import { emailIn } from "../lib/inputs.ts";
import { aSend } from "../lib/limits.ts";
import { deliver, mustSend } from "../lib/mail.ts";
import { linksFor } from "../lib/settings.ts";

export default defineAction({
  description: "Sends a code to choose a new password, if the address has an account",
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
    const email = emailIn(input.email);
    await aSend(ctx, { account: email, address: input.address });
    mustSend(ctx);
    const db = ctx.as().db;
    const codes = db.collection<Code>("email_code");
    const known = await db.collection<Login>("email_login").findOne({ _id: email }) ??
      await codes.findOne({ email, purpose: "verify" }) ??
      await db.collection<Person>("person").findOne({ email });
    if (!known) return { email };
    const now = Date.now();
    const code = newCode();
    const expires = new Date(now + CODE_MINUTES * 60_000).toISOString();
    const id = newToken(16);
    await codes.insertOne({
      _id: id,
      email,
      purpose: "reset",
      hash: await seal(linksFor(ctx), codeText("reset", email, code)),
      tries: 0,
      expires,
      until: expires,
      at: new Date(now).toISOString(),
    });
    try {
      await deliver(ctx, "reset", email, { code }, input.host);
    } catch (error) {
      await codes.deleteOne({ _id: id });
      throw error;
    }
    await codes.deleteMany({ email, purpose: "reset", _id: { $ne: id } });
    return { email };
  },
});
