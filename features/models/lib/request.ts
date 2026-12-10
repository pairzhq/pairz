/**
 * A model request's parts, as the models Actions take them. Their comments are `//`: a doc comment
 * on a type a field names would be a description its schema never had.
 */
import type { Json } from "../../../runtime/mod.ts";

// A model: its name, its settings, or a list of them to try in order (a `ModelRef`).
export type ModelInput = string | Record<string, unknown> | Json[];

// A message of the conversation, as `llm.generate` checks it.
export type RequestMessage = {
  role: "user" | "assistant" | "tool";
  text?: string;
  toolCalls?: Json[];
  toolCallId?: string;
  [field: string]: unknown;
};

// `model`, `instructions`, the tools offered, and the tags its use carries: the llm Actions'
// inputs but their conversation (`messages`), which each checks its own way.
export type Request = {
  model: ModelInput;
  instructions?: string;
  tools?: Json[];
  tags?: Record<string, string>;
};
