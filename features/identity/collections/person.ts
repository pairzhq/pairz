/** People: who signs in. Their id is what everything they do records. */
import { defineCollection, type Infer } from "../../../runtime/mod.ts";

// Written by hand: the schema leaves its documents open (no `additionalProperties: false`),
// which a type can't say.
const personSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    email: { type: "string" },
    picture: { type: "string" },
    /** Where each sign-in method knows them: `{ google: "1234" }`. */
    accounts: { type: "object", additionalProperties: { type: "string" } },
    /** When they last chose their name, or none (`person.rename`): sign-ins leave it so. */
    named: { type: "string" },
    at: { type: "string" },
  },
  required: ["at"],
} as const;

export default defineCollection({
  schema: personSchema,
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

export type Person = Infer<typeof personSchema> & { _id: string };
