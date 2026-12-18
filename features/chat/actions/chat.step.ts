/**
 * `chat.step`: a step's model call, on the record. Its input names the step
 * (its run, its number, its agent and thread), so a retried turn makes the
 * same call, and reads the model's answer from the log instead of asking it
 * again: what it wrote, the calls it asked for, its state and usage. It
 * streams the request its turn built (lib/steps.ts), its words live as they
 * come. A call cut short mid-stream answered nothing: it asks the model
 * again, which is harmless, since none of that step's calls ran yet.
 *
 * Its model's state (`state`: signed thinking, encrypted reasoning, an
 * engine's session) stays off the log, as it stays off messages' events:
 * the record keeps the rest, and the whole answer is kept apart, so a
 * retry still gets it.
 *
 * Internal: no `allow`, so only code calls it (`chat.turn`, as its agent).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { type Plan, taken } from "../lib/steps.ts";
import type { Integer } from "../lib/types.ts";

export default defineAction({
  description: "A step's model call, on the record",
  private: ["state"],
  run: (ctx, input: { run: string; step: Integer; agent: string; thread: string }): Promise<Plan> =>
    taken(input)(ctx),
});
