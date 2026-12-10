/**
 * `person.rename` `{ name }`: the name a person goes by, which everyone sees
 * (their menu, home's greeting, the people beside them, agents). Theirs
 * alone: always their own, never through a key or an agent. One line (runs
 * of spaces, tabs and breaks are one space), trimmed; empty, they have none.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { Person } from "../collections/person.ts";

/** The longest name someone gives themselves, in characters, once it's one line. */
const LONGEST = 80;

export default defineAction({
  description: "Sets the name you go by; an empty one clears it",
  allow: inPerson,
  run: async (ctx, input: {
    // Room for the spaces around it; the name itself is checked below, in words people read.
    /** @maxLength 200 */
    name: string;
  }) => {
    const name = input.name.replace(/[\s\p{Cc}]+/gu, " ").trim();
    if ([...name].length > LONGEST) {
      throw failure("invalid", `A name is at most ${LONGEST} characters.`, { public: true });
    }
    const people = ctx.as().db.collection<Person>("person");
    const known = await people.findOne({ _id: ctx.actor!.id });
    const now = new Date().toISOString();
    await people.updateOne({ _id: ctx.actor!.id }, {
      $set: { ...(name ? { name } : {}), named: now, at: known?.at ?? now },
      ...(name ? {} : { $unset: { name: "" } }),
    }, { upsert: true });
    return { name: name || null };
  },
});
