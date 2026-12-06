/**
 * The people an app serving one org names (the `orgPeople` resource: by
 * their id, or the email they sign in with, the role each joins with) are
 * let into the org as they come: made (`person.created`), or signed in
 * (`credential.created`). The role is for joining, as `org.join`'s: someone
 * in the org already keeps theirs. On the app's own authority (`as`), from
 * when it starts: someone named later joins as they next sign in.
 */
import type { Event, ProcessorDef } from "../../../../runtime/mod.ts";

/** Whom it's about: the person made, or the one a session is for. */
const personIn = (event: Event) =>
  String(
    event.type === "credential.created"
      ? (event.data.doc as { person: string }).person
      : event.data._id,
  );

export const orgPeopleProcessor: ProcessorDef = {
  on: ["person.created", "credential.created"],
  key: personIn,
  as: "org-people",
  start: "now",
  run: async (ctx, event) => {
    const named = Object.entries((ctx.resources.orgPeople ?? {}) as Record<string, string>);
    if (!named.length) return;
    const id = personIn(event);
    const person = await ctx.db.collection<{ email?: string }>("person").findOne({ _id: id });
    const email = person?.email?.toLowerCase();
    const role = named.find(([who]) => who === id || who.toLowerCase() === email)?.[1];
    if (role) await ctx.call("org.join", { person: id, role });
  },
};
