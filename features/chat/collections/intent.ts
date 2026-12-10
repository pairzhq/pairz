/**
 * A turn's step before it commits: the tool calls its model asked for,
 * written before any of them runs, and what each returned as soon as it did.
 * A retried turn finds it and goes on with these same calls instead of asking
 * the model again: a call that returned isn't run again, one cut short runs
 * again as itself (the same `callId`). It goes in the commit that writes the
 * step; a turn that ends without that (failed for good, or stopped) keeps it
 * as its step, saying which calls never returned. One per running turn, by
 * the turn's id; trusted code's only, and no events.
 */
import { defineCollection } from "../../../runtime/mod.ts";
import type { LlmState, ToolCall } from "../../models/contract.ts";
import type { Integer, Told } from "../lib/types.ts";

// What its schema says: `Intent`, below, is how chat writes one. Its fields' comments are `//`: a
// doc comment would be a description its schema never had.
interface IntentFields {
  thread: string;
  agent: string;
  // Its place in the turn: the step's message is `<turn>:<step>`.
  step: Integer;
  // What the model wrote with its calls.
  text?: string;
  // Its model's state, sent back with the step.
  state?: Record<string, unknown>;
  // What the turn was told, when the step is its first message.
  told?: { name: string; text: string; [field: string]: unknown }[];
  // The calls, in the model's order.
  calls: { id: string; name: string; input?: Record<string, unknown>; [field: string]: unknown }[];
  // What each call returned, by its place in `calls`.
  outputs: Record<string, string>;
  // The question a call asked as it ran (`ToolContext.ask`), by its place in `calls`.
  asks?: Record<string, { to: string; text: string; [field: string]: unknown }>;
  // Calls run again once their questions were answered, by place in `calls`: the call's own id
  // (it runs as itself) and the question it asked.
  again?: Record<string, { call: string; question: string; [field: string]: unknown }>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<IntentFields>({ events: false });

/** An intent, as it is written: its `_id` is its turn's. */
export type Intent = {
  thread: string;
  agent: string;
  step: number;
  text?: string;
  state?: LlmState;
  told?: Told[];
  calls: ToolCall[];
  outputs: Record<string, string>;
  asks?: Record<string, Question>;
  again?: Record<string, { call: string; question: string }>;
  at: string;
};

/** What a tool asks someone, its call waiting for their answer (`ToolContext.ask`). */
export type Question = { to: string; text: string };
