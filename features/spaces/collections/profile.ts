/**
 * How people show, to everyone in the org (people and agents alike): their
 * name, and picture (collection `profile`, its `_id` the person's id). Kept
 * from what sign-in verified (the identity feature's `person`, whose emails
 * stay their own): a person's id is what everything they do records, and
 * this is what's shown in its place, in pages and in agents' prompts. Only
 * the system writes it.
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { namesOf, peopleIn } from "../lib/names.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ProfileFields {
  // Their name as they signed in; else their email's name (before the `@`).
  name?: string;
  picture?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ProfileFields>({
  queries: {
    /**
     * Names by id (`{ ids }`, a member key `person:<id>` too): what shows
     * people, wherever (Views, pages, a terminal's commands); a browser reads
     * profiles only through it.
     */
    names: {
      description: "People's names by id, as everyone in the org sees them",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (profiles, params) => {
        const { ids: asked } = (params ?? {}) as { ids?: unknown };
        const given = Array.isArray(asked) ? asked : [];
        const ids = peopleIn(given.filter((id): id is string => typeof id === "string"))
          .slice(0, 500);
        if (!ids.length) return {};
        return namesOf(await profiles.find({ _id: { $in: ids } }) as Profile[]);
      },
    },
    /** Pictures by id (`{ ids }`), for faces beside those names: only those who have one. */
    pictures: {
      description: "People's pictures by id: only those who have one",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (profiles, params) => {
        const { ids: asked } = (params ?? {}) as { ids?: unknown };
        const given = Array.isArray(asked) ? asked : [];
        const ids = peopleIn(given.filter((id): id is string => typeof id === "string"))
          .slice(0, 500);
        if (!ids.length) return {};
        const found = await profiles.find({ _id: { $in: ids } }) as Profile[];
        return Object.fromEntries(found.flatMap((p) => p.picture ? [[p._id, p.picture]] : []));
      },
    },
  },
});

export type Profile = ProfileFields & { _id: string };
