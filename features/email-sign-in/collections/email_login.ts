/**
 * Email sign-in's addresses: one per address it knows, by the address itself
 * (`_id`, lowercased), so one address is never two accounts. Whose it is
 * (`person`), whether they proved it's theirs (`verified`: a code, a link,
 * or an import that says so), and the hash of their password (`hash`, a
 * private field: no event, no actor's read and no View ever holds it; none
 * until one is set). Only the system reads or writes it (the feature's
 * guard): every change is on the record, without the hash.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface LoginFields {
  person: string;
  verified: boolean;
  // Its password's hash (see password sign-in's lib/password.ts): private.
  hash?: string;
  // When its password was last set.
  changed?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<LoginFields>({
  private: ["hash"],
  indexes: [["person"]],
});

export type Login = LoginFields & { _id: string };
