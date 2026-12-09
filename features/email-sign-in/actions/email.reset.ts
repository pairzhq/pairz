/**
 * `email.reset` `{ email, code, password }`: the code proves the address is
 * theirs: the password is set (and the address confirmed), every other
 * session of theirs ends, and a new one starts. A Google sign-in's person
 * gets a password this way too.
 *
 * The route passes who calls (`address`) for the limits. Unrecorded: inputs
 * hold codes and passwords, and answers sessions.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import type { Code } from "../collections/email_code.ts";
import type { Login } from "../collections/email_login.ts";
import { redeem, WRONG_CODE } from "../lib/codes.ts";
import { codeIn, emailIn } from "../lib/inputs.ts";
import { byEmail } from "../lib/limits.ts";
import { keepPassword, personFor } from "../lib/people.ts";
import {
  aTry,
  hashPassword,
  keepPerson,
  passwordIn,
  sessionFor,
} from "../../password-sign-in/contract.ts";
import { linksFor } from "../lib/settings.ts";

export default defineAction({
  description: "Sets a new password with the code sent to the address: a new session",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    /** @maxLength 20 */
    code: string;
    /** @maxLength 1024 */
    password: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    const email = emailIn(input.email);
    const password = passwordIn(input.password);
    await aTry(ctx, { account: email, address: input.address }, byEmail(ctx));
    if (!await redeem(ctx, linksFor(ctx), "reset", email, codeIn(input.code))) {
      throw failure("invalid", WRONG_CODE, { public: true });
    }
    const db = ctx.as().db;
    const login = await db.collection<Login>("email_login").findOne({ _id: email });
    // A sign-up still waiting gives its name.
    const signUp = login ? null : await db.collection<Code>("email_code")
      .findOne({ email, purpose: "verify" }, { sort: { at: -1 } });
    const { person, new: made } = await personFor(ctx, email, login);
    await keepPassword(ctx, email, person, await hashPassword(password), login);
    await keepPerson(ctx, person, { email, name: signUp?.name });
    // A password replaced: wherever else they were signed in, they're out.
    if (login?.hash) await ctx.call("credential.revoke", { person });
    return { person, session: await sessionFor(ctx, person), new: made };
  },
});
