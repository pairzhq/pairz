/**
 * `person.email`: the email someone proved, for features that match people
 * by it (an invitation). The system's.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Person } from "../collections/person.ts";

export default defineAction({
  description: "The email a person proved when they signed in, if any",
  record: false,
  run: async (ctx, input: { person: string }) => {
    const found = await ctx.as().db.collection<Person>("person").findOne({ _id: input.person });
    return { email: found?.email?.toLowerCase() ?? null };
  },
});
