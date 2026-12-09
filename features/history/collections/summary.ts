/**
 * Summary nodes: a binary tree of lines over each thread's shared messages,
 * and one over each agent's steps there, which only that agent reads.
 */
import { defineCollection } from "../../../runtime/mod.ts";

/** @integer */
type Integer = number;

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface SummaryFields {
  thread: string;
  // A node at `level` covers 2^level messages, from `index` × 2^level on.
  level: Integer;
  index: Integer;
  text: string;
  bytes: Integer;
  // Level 0: the message it summarizes.
  message?: string;
  // In an agent's tree of its steps: that agent, the only one it's shown to.
  agent?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Summary = SummaryFields & { _id: string };

export default defineCollection<SummaryFields>({
  // A thread's tree, level by level: what `of` reads, and what goes when the thread does.
  indexes: [["thread", "level", "index"]],
  queries: {
    /** A thread's summary tree, level by level. */
    of: {
      description: "A thread's summary tree, level by level",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (summaries, params) =>
        summaries.find({ thread: (params as { thread: string }).thread })
          .sort({ level: 1, index: 1 }),
    },
  },
});
