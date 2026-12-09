/**
 * `password.sign-in` `{ identifier, password }`: a session for whoever's
 * identifier and password these are. A hash another app made (bcrypt), or
 * one weaker than now, is made again now that the password is typed.
 * Anything else is one refusal (`unauthorized`), as slow for an identifier
 * nobody has, so it says nothing about who has one.
 *
 * The route passes who calls (`address`) for the limits, counted by
 * identifier (`password_rate`). Unrecorded: its input holds a password, its
 * answer a session.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import type { PasswordLogin } from "../collections/password_login.ts";
import { identifierIn } from "../lib/identifiers.ts";
import { aTry, byIdentifier } from "../lib/limits.ts";
import { hashPassword, noPassword, stale, verifyPassword } from "../lib/password.ts";
import { sessionFor } from "../lib/people.ts";
import { passwordOf } from "../lib/settings.ts";

const WRONG = "That username and password don't match.";

export default defineAction({
  description: "Signs in with an identifier and a password: the person, and a new session",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 200
     */
    identifier: string;
    /** @maxLength 1024 */
    password: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    const identifier = identifierIn(input.identifier, passwordOf(ctx).ignore);
    await aTry(ctx, { account: identifier, address: input.address }, byIdentifier(ctx));
    const logins = ctx.as().db.collection<PasswordLogin>("password_login");
    const login = await logins.findOne({ _id: identifier });
    if (!login?.hash) {
      await noPassword(input.password);
      throw failure("unauthorized", WRONG, { public: true });
    }
    if (!await verifyPassword(input.password, login.hash)) {
      throw failure("unauthorized", WRONG, { public: true });
    }
    if (stale(login.hash)) {
      await logins.updateOne({ _id: identifier }, {
        $set: { hash: await hashPassword(input.password) },
      });
    }
    return { person: login.person, session: await sessionFor(ctx, login.person) };
  },
});
