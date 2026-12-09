/**
 * Credentials: what a connection shows to be someone: a session, from a
 * sign-in. Only a hash of each secret is kept: the secret is shown once,
 * when it's made. Deleting one revokes it.
 */
import { defineCollection, type Infer } from "../../../runtime/mod.ts";
import { hash } from "../lib/secret.ts";

// Written by hand: the schema leaves its documents open (no `additionalProperties: false`),
// which a type can't say.
const credentialSchema = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["session"] },
    /** Whom it proves. */
    person: { type: "string" },
    /** The first characters of its secret, to tell sessions apart. */
    hint: { type: "string" },
    expires: { type: "string" },
    /** A session of platform staff's, who reach the whole org. */
    staff: { type: "boolean" },
    at: { type: "string" },
  },
  required: ["kind", "person", "at"],
} as const;

export default defineCollection({
  schema: credentialSchema,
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

export type Credential = Infer<typeof credentialSchema> & { _id: string };
