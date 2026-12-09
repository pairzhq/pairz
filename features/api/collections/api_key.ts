/**
 * Developer keys: what code shows to call the app (`Authorization: Bearer
 * <key>`). A key is its person's, a member of one space (`in`, as
 * `key:<id>`, with its `role`), and may use only what its `scope` lists:
 * Actions, queries and Views, and collections read and written directly, by
 * name. Its id is the start of its secret's hash, and only that hash is kept
 * (`hash`, never read from outside): the secret is shown once, when it's made.
 *
 * Its record lives in its space (the spaces feature's `shared`): whoever reads
 * the space sees its keys, and its managers revoke them; a key itself, or an
 * agent working for one, never reads or changes a key (lib/rules.ts).
 */
import { defineCollection, inPerson, type Scope } from "../../../runtime/mod.ts";
import { actorOf, type KeyActor } from "../lib/actor.ts";
import { hash } from "../lib/secret.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface KeyFields {
  // The SHA-256 of its secret, hex: what a secret is looked up by.
  hash: string;
  // Whom it acts as.
  person: string;
  // The space it's a member of: what it reaches, and where what it makes goes.
  in: string;
  // What its person calls it ("Support bot").
  name: string;
  // The first characters of its secret, to tell keys apart.
  hint: string;
  // Its role in its space, as its scope says: `editor` when it calls or writes, else `viewer`.
  role: "editor" | "viewer";
  // What it may use, by exact name.
  scope: {
    call?: string[];
    query?: string[];
    view?: string[];
    read?: string[];
    write?: string[];
  };
  // When it was last used (to the minute).
  used?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/** A key as it's read from outside: everything but its hash. */
export type ApiKey = {
  _id: string;
  person: string;
  in: string;
  name: string;
  hint: string;
  role: "editor" | "viewer";
  scope: Scope;
  used?: string;
  at: string;
};

/** A key as it's kept. */
export type StoredKey = ApiKey & { hash: string };

export default defineCollection<KeyFields>({
  indexes: [["hash"], ["person"], ["in"]],
  private: ["hash"],
  queries: {
    /** The asker's own keys (in a space, with `in`), newest first. */
    mine: {
      description: "The asker's own keys (in a space, with `in`), newest first",
      allow: inPerson,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (keys, params, ctx) => {
        const { in: space } = (params ?? {}) as { in?: string };
        return keys.find(
          { person: ctx.actor?.id ?? "", ...(space ? { in: space } : {}) },
          { sort: { at: -1 } },
        );
      },
    },
    /**
     * Who a secret proves, if anyone: the key's person, with the key and its
     * scope. The system's: the API asks it once per request.
     */
    actor: {
      description: "Who a key's secret proves, if anyone: its person, with the key and its scope",
      run: async (keys, params): Promise<KeyActor | null> => {
        const { secret } = params as { secret: string };
        const found = await keys.findOne({ hash: await hash(String(secret ?? "")) });
        return found ? actorOf(found as unknown as StoredKey) : null;
      },
    },
  },
});
