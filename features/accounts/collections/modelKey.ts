/**
 * An org's own key for a model provider (`_id`, the provider's id), or a
 * person's own (`person:<id>:<provider>`, with `person` and `provider`):
 * sealed, in a private field, as an account's tokens are, with its last
 * characters to tell it apart. Nobody reads the collection: `modelKey.list`
 * says what the org keeps, the query `mine` what the person asking keeps
 * (never the key), and `modelKey.open` opens one for a model call.
 */
import { defineCollection, people, personOf } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ModelKeyFields {
  hint?: string;
  // A person's own: whose, and for which provider.
  person?: string;
  provider?: string;
  by: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ModelKeyFields>({
  private: ["sealed"],
  queries: {
    /** `mine` `{}`: the person's own keys: each provider, and its last characters. */
    mine: {
      description: "The asker's own model keys: each provider, and its last characters",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (keys, _, ctx) => {
        const person = personOf(ctx.actor);
        if (!person) return [];
        const found = await keys.find({ person }) as ModelKeyDoc[];
        return found.map((k) => ({
          provider: k.provider ?? k._id,
          ...(k.hint ? { hint: k.hint } : {}),
          at: k.at,
        }));
      },
    },
  },
});

export type ModelKeyDoc = ModelKeyFields & { _id: string; sealed: unknown };
