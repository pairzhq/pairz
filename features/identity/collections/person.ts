/** People: who signs in. Their id is what everything they do records. */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PersonFields {
  name?: string;
  email?: string;
  picture?: string;
  // Where each sign-in method knows them: `{ google: "1234" }`.
  accounts?: Record<string, string>;
  // When they last chose their name, or none (`person.rename`): sign-ins leave it so.
  named?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<PersonFields>({
  indexes: [["email"]],
  queries: {
    /** What a sign-in verified about someone (name, email, picture), for the host: no `allow`. */
    profile: {
      description: "What a sign-in verified about someone: their name, email and picture",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (people, params) => {
        const { person } = params as { person: string };
        const found = await people.findOne({ _id: person });
        return found
          ? {
            ...(found.name ? { name: found.name } : {}),
            ...(found.email ? { email: found.email } : {}),
            ...(found.picture ? { picture: found.picture } : {}),
          }
          : null;
      },
    },
  },
});

export type Person = PersonFields & { _id: string };
