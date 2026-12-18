/**
 * What a person let an agent do without asking again: one kind of work
 * (`work`) on one thing (`on`: a computer's desk, a place a share goes), in
 * one conversation (`thread`), always, one exact thing once (`once`, the
 * detail it was for, and, asked in an agent's turn, the call that asked:
 * `call`, which only that call's run again takes; used up when it's done),
 * or whenever what they set up
 * runs (`origin` and `rev`: a routine, as it was when they said yes). It's
 * theirs (`owner`): it lets only what they'd be asked. The feature that
 * asks adds what it needs of its own (computers: `computer`).
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import type { Integer } from "../lib/types.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface GrantFields {
  // Who said yes.
  owner: string;
  agent: string;
  // What kind of work it lets: a computer's `terminal`, `jobs`, `writes`; a `share`.
  work: string;
  // What it's for: a desk; a place.
  on: string;
  // Only in this conversation.
  thread?: string;
  // Only this, once; asked in an agent's turn, by the call that asked (its run again takes it).
  once?: string;
  call?: string;
  // Only when this runs (chat's `originKey`), at this version of it.
  origin?: string;
  rev?: Integer;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<GrantFields>({
  indexes: [["on", "agent", "work"], ["origin"]],
  queries: {
    /** What the asker has let agents do. */
    mine: {
      description: "What the asker has let agents do",
      allow: people,
      run: (grants) => grants.find({}, { sort: { at: 1 } }),
    },
    /** What the asker lets for what they set up to run, at any version of it. */
    forOrigin: {
      description: "What the asker lets for what they set up to run, at any version of it",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (grants, params) => grants.find({ origin: (params as { origin: string }).origin }),
    },
  },
});

export type Grant = GrantFields & { _id: string };
