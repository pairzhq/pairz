/**
 * `email.verify` `{ email, code }`: the code confirms its sign-up: the
 * person (who the address already was, or someone new), their login with
 * that password, and a session.
 *
 * The route passes who calls (`address`) for the limits. Unrecorded: inputs
 * hold passwords and codes, and answers sessions.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import type { Login } from "../collections/email_login.ts";
import { redeem, WRONG_CODE } from "../lib/codes.ts";
import { codeIn, emailIn } from "../lib/inputs.ts";
import { byEmail } from "../lib/limits.ts";
import { keepPassword, personFor } from "../lib/people.ts";
import { aTry, keepPerson, sessionFor } from "../../password-sign-in/contract.ts";
import { linksFor } from "../lib/settings.ts";

export default defineAction({
  description: "Confirms an address with its code: the account, and a session",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    /** @maxLength 20 */
    code: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    const email = emailIn(input.email);
    await aTry(ctx, { account: email, address: input.address }, byEmail(ctx));
    const waiting = await redeem(ctx, linksFor(ctx), "verify", email, codeIn(input.code));
    if (!waiting?.pending) throw failure("invalid", WRONG_CODE, { public: true });
    const login = await ctx.as().db.collection<Login>("email_login").findOne({ _id: email });
    const { person, new: made } = await personFor(ctx, email, login);
    // A password set since (a reset) stays: this sign-up waited from before it.
    const hash = login?.verified && login.hash ? login.hash : waiting.pending;
    await keepPassword(ctx, email, person, hash, login);
    await keepPerson(ctx, person, { email, name: waiting.name });
    return { person, session: await sessionFor(ctx, person), new: made };
  },
});
