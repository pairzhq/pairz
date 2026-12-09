/**
 * `password.change` `{ password, new }`: a person signed in changes their
 * own, with the one they have: every session of theirs ends, and a new one
 * starts. Theirs alone (`inPerson`).
 *
 * The route passes who calls (`address`) for the limits, counted by
 * identifier (`password_rate`). Unrecorded: its input holds passwords, its
 * answer a session.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { PasswordLogin } from "../collections/password_login.ts";
import { passwordIn } from "../lib/inputs.ts";
import { aTry, byIdentifier } from "../lib/limits.ts";
import { hashPassword, verifyPassword } from "../lib/password.ts";
import { sessionFor } from "../lib/people.ts";

export default defineAction({
  description: "Changes your password, with the one you have: your other sessions end",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 1024 */
    password: string;
    /** @maxLength 1024 */
    new: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    const person = ctx.actor!.id;
    const system = ctx.as();
    const logins = system.db.collection<PasswordLogin>("password_login");
    const login = await logins.findOne({ person });
    if (!login) {
      throw failure("not_found", "You don't sign in here with a password.", { public: true });
    }
    await aTry(ctx, { account: login._id, address: input.address }, byIdentifier(ctx));
    if (!login.hash || !await verifyPassword(input.password, login.hash)) {
      throw failure("unauthorized", "That isn't your password.", { public: true });
    }
    const hash = await hashPassword(passwordIn(input.new));
    await logins.updateOne({ _id: login._id }, {
      $set: { hash, changed: new Date().toISOString() },
    });
    // A password replaced: wherever else they were signed in, they're out.
    await system.call("credential.revoke", { person });
    return { person, session: await sessionFor(system, person) };
  },
});
