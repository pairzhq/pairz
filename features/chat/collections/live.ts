/**
 * What agents are writing right now: one document per running turn, its
 * current step's answer so far and the tools it is calling. Kept in memory
 * only. It goes in the same commit that writes what it became (the step, or
 * the reply), so a View never shows both, or neither; a turn stopped, or
 * failing for good, keeps the step it shows (chat.failed). A contact reads one
 * only while it shows nothing private: no tool call, no broken call's
 * reason, and words only when its turn offers no tools (`open`: every step
 * an answer); else, only that the agent is at work.
 */
import { defineCollection } from "../../../runtime/mod.ts";
import type { Integer } from "../lib/types.ts";

// A step's tool call, with what it returned once it has (a `//` comment: a doc comment would be
// a description its schema never had).
export type LiveCall = {
  id: string;
  name: string;
  input?: Record<string, unknown>;
  output?: string;
  [field: string]: unknown;
};

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
export interface LiveFields {
  thread: string;
  agent: string;
  // The turn writing it (its `_id` too), and the step it shows (its message is `<turn>:<step>`).
  turn: string;
  step?: Integer;
  // The step's answer so far.
  text: string;
  // The step's tool calls, each with what it returned once it has.
  calls: LiveCall[];
  // The model's call broke and is tried again: its `attempt`, `at` when, and why. What `text` and
  // `calls` show is the broken attempt's, until the new one writes.
  retry?: { attempt: Integer; at: string; reason: string; [field: string]: unknown };
  // Its model waits for the computer it runs on to wake (a person's plan on a cloud computer),
  // since `at`, for about `seconds` when the app says, `slower` than usual when it says so. Gone
  // once it's awake.
  waking?: { at: string; seconds?: number; slower?: boolean; [field: string]: unknown };
  // Its turn offers no tools, so every step is an answer: its words may show to a contact as
  // they're written. Without it, a step being written may turn out private (its tools' calls,
  // what it says before them): a contact sees only that the agent is at work, never the words.
  open?: boolean;
  // Its thread's space (with the access feature): who may read it is who may read the thread.
  in?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<LiveFields>({ durable: false });

/** A live document; `LiveFields` is one as it's written (`Omit` would lose its open fields). */
export type Live = LiveFields & { _id: string };
