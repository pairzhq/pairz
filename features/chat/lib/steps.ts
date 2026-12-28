/**
 * A step's model call, between `chat.turn` and `chat.step`. A turn builds its
 * request once a run (its conversation grows in memory, step by step), and
 * calls `chat.step` for each step with only what names the step (`Stepping`):
 * that call is on the record, so a retried turn makes the same call and reads
 * the model's answer from the log instead of asking again. Its handler streams
 * what the turn handed it here, in this process, for that step (`think`,
 * `taken`): the request never goes in the call's input, so the log keeps the
 * model's answer, not the conversation it was sent.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { LlmState, StopReason, ToolCall } from "../../models/contract.ts";

/**
 * What a step's model answered, as the record keeps it: what it wrote, the
 * calls it asked for (none: it's the turn's answer), its state, how it stopped
 * (when its provider says), and its usage.
 */
export type Plan = {
  text: string;
  calls: ToolCall[];
  state?: LlmState;
  stop?: StopReason;
  usage?: Record<string, unknown>;
};

/** Which step: its run, its number in it, its agent and its thread (`chat.step`'s input). */
export type Stepping = { run: string; step: number; agent: string; thread: string };

/** How a step's model call streams, handed by its turn, by `<run>:<step>`. */
const taking = new Map<string, (ctx: Context) => Promise<Plan>>();

/**
 * A step's model answer, on the record: `stream` asks the model, unless the
 * record has its answer already (a retried turn).
 */
export async function think(
  ctx: Context,
  at: Stepping,
  stream: (ctx: Context) => Promise<Plan>,
): Promise<Plan> {
  const key = `${at.run}:${at.step}`;
  taking.set(key, stream);
  try {
    return await ctx.call<Plan>("chat.step", at);
  } finally {
    if (taking.get(key) === stream) taking.delete(key);
  }
}

/** How the step `at` streams, as its turn handed it here. */
export function taken(at: Stepping): (ctx: Context) => Promise<Plan> {
  const stream = taking.get(`${at.run}:${at.step}`);
  if (!stream) throw new Error(`Step ${at.step} of ${at.run} isn't being taken here`);
  return stream;
}
