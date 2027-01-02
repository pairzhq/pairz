/**
 * The environment of spaces (`envVar`): variables and secrets that what runs
 * in them is given: their computers' jobs and shells (those `computers`
 * says), and their published apps (all of them, and an app's own, `app`,
 * over them). Each says which spaces have it (`in`): one, several, or all
 * the org's, new ones too, less those left out. A name is there once in
 * each space, so what runs there is never given one of two.
 *
 * All spaces are the shared ones: a Personal space has only its own. What's
 * there is one person's, a guest's too, and no secret of the org's is
 * theirs to run with at home.
 *
 * Its spaces' members read names and the values of variables; a secret's
 * value is never read by anyone (a private field, sealed with the
 * `computers` resource's `key` when the app has one), only its `hint` (its
 * last characters, for a long one) shows it's there. Who manages every space
 * that has one changes it (`env.set`, `env.unset`; for all of them, who runs
 * the org). Queries: `here` (a space's, or, at `"*"`, all its reader sees;
 * with `app`, an app's own) and `apps` (every app's own there).
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { ALL, seenIn } from "../../spaces/contract.ts";
import { hadIn } from "../lib/env-places.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface EnvVarFields {
  // The spaces that have it (spaces' lib/seen.ts); an app's own: its space.
  in: string[];
  // An app's own (its id), over its space's; none: the spaces'.
  app?: string;
  name: string;
  // A variable's value; a secret has none here.
  value?: string;
  // A secret's value, sealed (private: no one reads it but the feature's Actions).
  sealed?: string;
  secret: boolean;
  // Given to jobs and shells on the spaces' computers (not only to their apps).
  computers: boolean;
  // A long secret's last characters (`••••1234`), to tell it apart.
  hint?: string;
  by: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/** What a page lists: a space's, or all the org's its reader sees. */
const listed = (place: string) => place === ALL ? { in: seenIn(ALL) } : hadIn([place]);

export default defineCollection<EnvVarFields>({
  private: ["sealed"],
  indexes: [["in"], ["name"]],
  queries: {
    /** A space's environment (its own, or an app's with `app`), by name. */
    here: {
      description: "A space's environment (its own, or an app's with `app`), by name",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (vars, params) => {
        const asked = params as { in: string; app?: string };
        return vars.find(
          { ...listed(asked.in), app: asked.app ?? { $exists: false } },
          { sort: { name: 1 } },
        );
      },
    },
    /** Every app's own in a space (`app` says whose), by name. */
    apps: {
      description: "Every app's own environment in a space, by name",
      allow: people,
      run: (vars, params) =>
        vars.find({ ...listed((params as { in: string }).in), app: { $exists: true } }, {
          sort: { name: 1 },
        }),
    },
  },
});

export type EnvVar = EnvVarFields & { _id: string };
