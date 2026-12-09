/**
 * `email.sign-up` `{ email, password, name? }`: the password, hashed,
 * waits with the name for the address to be confirmed, and a six-digit
 * code goes to it (the `verify` message). Nobody is made yet: identity's
 * `person.email` is an address someone proved. An address that has an
 * account already gets a word saying so instead (`exists`), and the answer
 * is the same, so it says nothing about who has one. Each sign-up waits
 * on its own (the latest three; a week): whoever confirms with a code
 * confirms the password that code came with, so a stranger signing up
 * with someone's address can't choose their password.
 *
 * The route passes who calls (`address`) for the limits. Unrecorded: inputs
 * hold passwords and codes, and answers sessions.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import type { Code } from "../collections/email_code.ts";
import type { Login } from "../collections/email_login.ts";
import { CODE_MINUTES, codeText, newCode, newToken, seal } from "../lib/codes.ts";
import { emailIn } from "../lib/inputs.ts";
import { aSend } from "../lib/limits.ts";
import { deliver, mustSend } from "../lib/mail.ts";
import { hashPassword, passwordIn } from "../../password-sign-in/contract.ts";
import { linksFor, signInOf } from "../lib/settings.ts";

/** How long a sign-up waits for its address to be confirmed, and how many at once. */
const WAITS = 7 * 86_400_000;
const AT_ONCE = 3;

export default defineAction({
  description: "Starts an account: a code to the address, its password waiting for it",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    /** @maxLength 1024 */
    password: string;
    /** @maxLength 120 */
    name?: string;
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
    if (signInOf(ctx).signUp === false) {
      throw failure("forbidden", "Accounts here are made by invitation.", { public: true });
    }
    const email = emailIn(input.email);
    const password = passwordIn(input.password);
    await aSend(ctx, { account: email, address: input.address });
    mustSend(ctx);
    const links = linksFor(ctx);
    // Hashed either way, so an address with an account answers as soon as one without.
    const pending = await hashPassword(password);
    const db = ctx.as().db;
    const login = await db.collection<Login>("email_login").findOne({ _id: email });
    if (login?.hash && login.verified) {
      await deliver(ctx, "exists", email, {}, input.host);
      return { email };
    }
    const codes = db.collection<Code>("email_code");
    const older = await codes.find({ email, purpose: "verify" }).sort({ at: -1 }).toArray();
    for (const old of older.slice(AT_ONCE - 1)) await codes.deleteOne({ _id: old._id });
    const now = Date.now();
    const code = newCode();
    const name = input.name?.trim();
    await codes.insertOne({
      _id: newToken(16),
      email,
      purpose: "verify",
      hash: await seal(links, codeText("verify", email, code)),
      pending,
      ...(name ? { name } : {}),
      tries: 0,
      expires: new Date(now + CODE_MINUTES * 60_000).toISOString(),
      until: new Date(now + WAITS).toISOString(),
      at: new Date(now).toISOString(),
    });
    await deliver(ctx, "verify", email, { code }, input.host).catch(async (error) => {
      await codes.deleteOne({ email, purpose: "verify", at: new Date(now).toISOString() });
      throw error;
    });
    return { email };
  },
});
