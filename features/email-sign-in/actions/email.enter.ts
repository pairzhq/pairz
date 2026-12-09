/**
 * `email.enter` `{ email, code, name? }`: the code proves the address is
 * theirs: the person (who it already was, or someone new, with the name
 * given), their address confirmed, and a session. Their password, if they
 * have one, stays as it is; without one, they sign in by code alone (or
 * choose one with `email.forgot`).
 *
 * The route passes who calls (`address`) for the limits, and the host the
 * page was served on (`host`) for what the message says. Unrecorded: inputs
 * hold codes, answers sessions.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import type { Login } from "../collections/email_login.ts";
import { redeem, WRONG_CODE } from "../lib/codes.ts";
import { codeIn, emailIn } from "../lib/inputs.ts";
import { byEmail } from "../lib/limits.ts";
import { personFor } from "../lib/people.ts";
import { aTry, keepPerson, sessionFor } from "../../password-sign-in/contract.ts";
import { linksFor, offered } from "../lib/settings.ts";

export default defineAction({
  description: "Signs in with the code sent to the address: the person, and a new session",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    /** @maxLength 20 */
    code: string;
    /** @maxLength 120 */
    name?: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    offered(ctx);
    const email = emailIn(input.email);
    await aTry(ctx, { account: email, address: input.address }, byEmail(ctx));
    if (!await redeem(ctx, linksFor(ctx), "signin", email, codeIn(input.code))) {
      throw failure("invalid", WRONG_CODE, { public: true });
    }
    const db = ctx.as().db;
    const logins = db.collection<Login>("email_login");
    const login = await logins.findOne({ _id: email });
    const { person, new: made } = await personFor(ctx, email, login);
    const now = new Date().toISOString();
    // The address is theirs: confirmed, and whatever password it has stays.
    await logins.updateOne({ _id: email }, {
      $set: { person, verified: true, at: login?.at ?? now },
    }, { upsert: true });
    await db.collection("email_code").deleteMany({ email, purpose: "signin" });
    await keepPerson(ctx, person, { email, name: input.name });
    return { person, session: await sessionFor(ctx, person), new: made };
  },
});
