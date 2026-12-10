/**
 * A space's environment (`envVar`): variables and secrets its computers'
 * jobs and shells run with (those `computers` says), and its published apps
 * (all of them, and an app's own, `app`, over the space's). One per space,
 * app and name (`_id`: `<space>|<app>|<name>`). It lives in the space (the
 * `shared` resource: `space`): its members read names and the values of
 * variables; a secret's value is never read by anyone (a private field,
 * sealed with the `computers` resource's `key` when the app has one), only
 * its `hint` (its last characters, for a long one) shows it's there. Its
 * managers change it (`env.set`, `env.unset`). Queries: `here` (the
 * space's, or an app's with `app`) and `apps` (every app's own there).
 */
import { defineCollection, people } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface EnvVarFields {
  space: string;
  // An app's own (its id), over the space's; none: the space's.
  app?: string;
  name: string;
  // A variable's value; a secret has none here.
  value?: string;
  // A secret's value, sealed (private: no one reads it but the feature's Actions).
  sealed?: string;
  secret: boolean;
  // Given to jobs and shells on the space's computers (not only to its apps).
  computers: boolean;
  // A long secret's last characters (`••••1234`), to tell it apart.
  hint?: string;
  by: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<EnvVarFields>({
  private: ["sealed"],
  indexes: [["space"]],
  queries: {
    /** A space's environment (its own, or an app's with `app`), by name. */
    here: {
      description: "A space's environment (its own, or an app's with `app`), by name",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (vars, params) => {
        const asked = params as { in: string; app?: string };
        return vars.find(
          { space: asked.in, app: asked.app ?? { $exists: false } },
          { sort: { name: 1 } },
        );
      },
    },
    /** Every app's own in a space (`app` says whose), by name. */
    apps: {
      description: "Every app's own environment in a space, by name",
      allow: people,
      run: (vars, params) =>
        vars.find({ space: (params as { in: string }).in, app: { $exists: true } }, {
          sort: { name: 1 },
        }),
    },
  },
});

export type EnvVar = EnvVarFields & { _id: string };
