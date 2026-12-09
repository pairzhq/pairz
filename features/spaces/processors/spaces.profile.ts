/**
 * A person's profile follows what sign-in verified about them (the identity
 * feature's `person`, as a sign-in or an org's door sets it): their name,
 * their picture. In order, per person.
 */
import { defineProcessor, type Event } from "../../../runtime/mod.ts";
import { keepProfile } from "../lib/profile.ts";

export default defineProcessor({
  on: ["person.created", "person.updated"],
  key: (event: Event) => String(event.data._id),
  run: async (ctx, event) => {
    const doc = event.data.doc as { _id: string; name?: string; email?: string; picture?: string };
    if (doc?._id) await keepProfile(ctx, doc);
  },
});
