/**
 * `password.import` `{ person, identifier, hash, name?, at? }`: someone
 * moving in with the hash another app kept (bcrypt's `$2a$`, `$2b$` or
 * `$2y$`, or one email sign-in reads), kept as it is and made again our way
 * at their first sign-in. An identifier that's someone else's is refused
 * (`invalid`), as is a hash it can't read.
 *
 * The system's alone (no `allow`), and unrecorded: its input holds a hash.
 * What it changes in the feature's records is on the record, without the
 * hash. Atomic: an import calls it in its transaction, so people come with
 * their passwords and roles, or nobody does.
 */
import { defineAction, failure } from "../../../runtime/mod.ts";
import { keep } from "../lib/accounts.ts";
import { readable } from "../lib/password.ts";

export default defineAction({
  description: "Brings in someone by identifier with their password's hash as another app kept it",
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
    /** @maxLength 300 */
    hash: string;
    /** @maxLength 120 */
    name?: string;
    // When they came, as the other app had it (ISO 8601).
    /** @maxLength 40 */
    at?: string;
  }) => {
    if (!readable(input.hash)) {
      throw failure("invalid", `${input.identifier}: not a password hash password sign-in reads`);
    }
    const kept = await keep(ctx, input, input.hash);
    return { person: input.person, new: kept.new };
  },
});
