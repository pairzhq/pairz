/**
 * `person.set`: what a sign-in method verified about someone (their email,
 * their name), or what an import brings. The system's: a person never sets
 * their own email. Their name is theirs, though (`person.rename`): once
 * they've chosen it (or chosen none), sign-ins keep it as they left it.
 * Atomic: an import calls it in its transaction, with the rest of what it
 * brings.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Person } from "../collections/person.ts";

export default defineAction({
  description: "Keeps what a sign-in verified about a person: their email, their name",
  atomic: true,
  run: async (ctx, input: { person: string; email?: string; name?: string; picture?: string }) => {
    // Whoever's code calls it (an admin's import), it keeps someone else: the system's write.
    const people = ctx.as().db.collection<Person>("person");
    const known = await people.findOne({ _id: input.person });
    await people.updateOne({ _id: input.person }, {
      $set: {
        ...(input.email ? { email: input.email.trim().toLowerCase() } : {}),
        // A name they chose themselves stays.
        ...(input.name && !known?.named ? { name: input.name } : {}),
        ...(input.picture ? { picture: input.picture } : {}),
        at: known?.at ?? new Date().toISOString(),
      },
    }, { upsert: true });
    return { new: !known };
  },
});
