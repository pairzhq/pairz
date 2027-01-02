/** Per thread: which lines are shown, and where whole messages start. */
import { defineCollection, type Json } from "../../../runtime/mod.ts";

/** @integer */
type Integer = number;

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface OutlineFields {
  // Shared messages with their line, and those in the tail (agents' steps aren't numbered).
  count: Integer;
  // The lines shown, oldest first (`Line`).
  lines: Json[];
  bytes: Integer;
  // How many shared messages have their line; and the first message without one, by when it was
  // written.
  boundary: Integer;
  since?: string;
  // What each message sent whole costs a prompt (estimated tokens).
  tail: Integer[];
  tailAt: string[];
  // And their ids: each is summarized as it leaves the tail.
  tailIds?: string[];
  // Which of them are agents' steps: each leaves as a line of its agent's own (`steps`).
  tailSteps?: boolean[];
  // Per agent, the lines of its steps that left the tail, which only it is sent (`Steps`): a
  // tree of its own, so nothing private merges with what others see.
  steps?: Record<string, unknown>;
  // It has weighed every message of the thread from its first (made by this compactor, not one
  // that came later or from before steps counted): until it first cuts, all of them can be sent.
  complete?: boolean;
  // While lines aren't written and their messages would be too much for a prompt: from when
  // messages are sent (where the tail starts), and how many before that, from `since`, aren't.
  waiting?: { from: string; messages: Integer; [field: string]: unknown };
  // The newest message when its tail last cut: state on messages up to it (thinking bound to the
  // old start) is stale.
  cutAt?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Outline = OutlineFields & {
  _id: string;
  waiting?: { from: string; messages: number };
  steps?: Record<string, Steps>;
};

/** An agent's steps in a thread: how many have a line, and the lines shown, as the outline's. */
export type Steps = { count: number; lines: Line[]; bytes: number };

/**
 * A line shown: its level and index in the tree, its size, and when its
 * newest message was written (lines kept before they said so have none).
 */
export type Line = [level: number, index: number, bytes: number, until?: string];

// Rewritten on every message, and nobody listens: no events.
export default defineCollection<OutlineFields>({ events: false });
