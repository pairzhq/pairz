/**
 * `email.accept` `{ token, password, name? }`: the link used: the password
 * set (the address confirmed: it came by email), and a session.
 *
 * The token travels in the link's fragment, which browsers never send to a
 * server, and is kept only as its seal (see lib/codes.ts). The route
 * passes who calls (`address`) for the limits. Unrecorded: inputs hold
 * tokens and passwords, answers sessions.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Login } from "../collections/email_login.ts";
import { byEmail } from "../lib/limits.ts";
import { keepPassword, personFor } from "../lib/people.ts";
import {
  aTry,
  hashPassword,
  keepPerson,
  passwordIn,
  sessionFor,
} from "../../password-sign-in/contract.ts";
import { invitationOf } from "../lib/invitations.ts";

export default defineAction({
  description: "Uses an invitation's link: the password chosen, and a session",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 20
     * @maxLength 200
     */
    token: string;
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
  }) => {
    const password = passwordIn(input.password);
    await aTry(ctx, { address: input.address }, byEmail(ctx));
    const { email } = await invitationOf(ctx, input.token);
    const login = await ctx.as().db.collection<Login>("email_login").findOne({ _id: email });
    const { person, new: made } = await personFor(ctx, email, login);
    await keepPassword(ctx, email, person, await hashPassword(password), login);
    await keepPerson(ctx, person, { email, name: input.name });
    // A password replaced: wherever else they were signed in, they're out.
    if (login?.hash) await ctx.call("credential.revoke", { person });
    return { person, session: await sessionFor(ctx, person), new: made };
  },
});
