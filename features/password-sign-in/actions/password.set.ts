/**
 * `password.set` `{ person, identifier, password?, name? }`: the person's
 * account: their identifier (moved there, when they had another), and their
 * password when it's given (8 characters at least: a password replaced ends
 * their sessions). Someone new is made under the id given, with the name (a
 * name they chose stays theirs: `person.rename`). An identifier that's
 * someone else's is refused (`invalid`).
 *
 * The system's alone (no `allow`): an admin's screen calls it through an
 * Action of the app's own that says who may. Unrecorded: its input holds a
 * password. What it changes in the feature's records is on the record,
 * without the hash. Atomic: it joins its caller's transaction (an account
 * made with the record it belongs to), and sessions it ends, end once that
 * commits.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { keep } from "../lib/accounts.ts";
import { passwordIn } from "../lib/inputs.ts";
import { hashPassword } from "../lib/password.ts";

export default defineAction({
  description: "Makes or changes someone's account by identifier, and their password when given",
  record: false,
  atomic: true,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 200
     */
    person: string;
    /**
     * @minLength 1
     * @maxLength 200
     */
    identifier: string;
    /** @maxLength 1024 */
    password?: string;
    /** @maxLength 120 */
    name?: string;
  }) => {
    const hash = input.password === undefined
      ? undefined
      : await hashPassword(passwordIn(input.password));
    const kept = await keep(ctx, input, hash);
    // A password replaced: wherever they were signed in, they're out.
    if (kept.replaced) await ctx.as().call("credential.revoke", { person: input.person });
    return { person: input.person, new: kept.new };
  },
});
