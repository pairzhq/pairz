/**
 * The shell's state: one document per person, where they are. `open` is
 * what the screen shows (a kind and its item: a conversation, a workflow…);
 * `listed` is what the last numbered list showed, for picking one by number.
 * It's ordinary data: the screen follows it, and on a store that persists,
 * you continue where you left off.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// What the screen shows: a kind and its item (`shell.set` takes it too). Its comments are `//`: a
// doc comment would be a description its schema never had.
export type Open = { kind: string; item: Record<string, unknown>; [field: string]: unknown };

interface ShellFields {
  open?: Open;
  listed?: string[];
  // The space you work in: new conversations go there (see the access feature).
  space?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ShellFields>({
  queries: {
    /** This person's state (empty until they go somewhere). */
    mine: {
      description: "Where a person is in the terminal (empty until they go somewhere)",
      allow: (actor, params: { person: string }) =>
        actor.kind === "person" && actor.id === params.person,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (shells, params) => {
        const { person } = params as { person: string };
        return await shells.findOne({ _id: person }) ?? { _id: person };
      },
    },
  },
});
