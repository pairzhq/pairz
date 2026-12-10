/**
 * Credentials: what a connection shows to be someone: a session, from a
 * sign-in. Only a hash of each secret is kept: the secret is shown once,
 * when it's made. Deleting one revokes it.
 */
import { defineCollection } from "../../../runtime/mod.ts";
import { hash } from "../lib/secret.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CredentialFields {
  kind: "session";
  // Whom it proves.
  person: string;
  // The first characters of its secret, to tell sessions apart.
  hint?: string;
  expires?: string;
  // A session of platform staff's, who reach the whole org.
  staff?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CredentialFields>({
  indexes: [["person"]],
  queries: {
    /** Who a secret proves, if anyone: a person. Identity's `who` asks it for a session cookie. */
    actor: {
      description: "Who a session's secret proves, if anyone: a person",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (credentials, params) => {
        const { secret } = params as { secret: string };
        // A session only: a key identity made before (`kind: "key"`, unscoped) proves nobody now.
        const found = await credentials.findOne({ _id: await hash(secret), kind: "session" });
        if (!found || (found.expires && found.expires < new Date().toISOString())) return null;
        return { kind: "person", id: found.person, ...(found.staff ? { staff: true } : {}) };
      },
    },
  },
});

export type Credential = CredentialFields & { _id: string };
