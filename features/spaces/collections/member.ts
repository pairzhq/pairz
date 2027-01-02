/**
 * Memberships: who (a person, an agent, or another space) is a member of a
 * space, with what role. A space that's a member of another draws on it:
 * its members reach the other space too, with the role along that path. One
 * may last until a time (`until`): past it, reach ignores it, and a timer
 * removes it. They're documents, so every change is an event and reads are
 * cached.
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { type Everyone, everyone } from "../lib/who.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface MemberFields {
  // Who: `person:ana`, `agent:north`, `space:marketing`.
  member: string;
  // Where: a space's id, or a document's when it's shared on its own (`on` its collection).
  space: string;
  role: string;
  on?: string;
  // A space drawing on this one lets its contacts read it too (`read`): reference a line's
  // customers may see (a catalog, policies).
  contacts?: "read";
  // When it ends (ISO 8601): `member.set`'s `until`. None, it lasts.
  until?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/** How many people and agents a space has, as `counts` answers. */
export type Counted = { space: string; people: number; agents: number };

export default defineCollection<MemberFields>({
  indexes: [["member"], ["space"]],
  queries: {
    /** Who's in the org, people and agents, each with where they are (lib/who.ts); `in`: in that space. */
    who: {
      description: "Who's in the org, or in a space (`in`): people and agents, with their roles",
      allow: people,
      run: (_members, input: { in?: string }, ctx): Promise<Everyone> => everyone(ctx, input.in),
    },
    /** How many people and agents each space has, of those whose members the asker reads. */
    counts: {
      description: "How many people and agents each space the asker reads the members of has",
      allow: people,
      run: async (members): Promise<Counted[]> => {
        // `person:` and `agent:m`: a member's key starts with its kind.
        const rows = await members.aggregate<
          { _id: { space: string; kind: string }; count: number }
        >([
          { $match: { on: { $exists: false } } },
          {
            $group: {
              _id: { space: "$space", kind: { $substr: ["$member", 0, 7] } },
              count: { $count: {} },
            },
          },
        ]);
        const counted = new Map<string, Counted>();
        for (const { _id: { space, kind }, count } of rows) {
          const of = counted.get(space) ?? { space, people: 0, agents: 0 };
          if (kind === "person:") of.people += count;
          else if (kind.startsWith("agent:")) of.agents += count;
          counted.set(space, of);
        }
        return [...counted.values()];
      },
    },
  },
});

export type Member = MemberFields & { _id: string };
