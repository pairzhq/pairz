/**
 * Password sign-in's accounts: one per identifier (`_id`, as it's read: see
 * lib/identifiers.ts), so one identifier is never two people. Whose it is
 * (`person`: one each), and the hash of their password (`hash`, a private
 * field: no event, no actor's read and no View ever holds it; none until one
 * is set). Only the system reads or writes it (the feature's guard): every
 * change is on the record, without the hash.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PasswordLoginFields {
  person: string;
  // Its password's hash (see lib/password.ts): private.
  hash?: string;
  // When its password was last set.
  changed?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<PasswordLoginFields>({
  private: ["hash"],
  indexes: [["person"]],
});

export type PasswordLogin = PasswordLoginFields & { _id: string };
