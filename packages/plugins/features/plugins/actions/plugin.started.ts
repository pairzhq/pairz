/** `plugin.started`: what the org started with, as the asker reads it, and what they could add in `in` (lib/started.ts). Unrecorded. */
import { defineAction, people } from "pairz";
import { started } from "../lib/started.ts";

export default defineAction({
  description: "Shows what the org started with, and what the asker could add where they are",
  record: false,
  allow: people,
  run: (ctx, input: {
    // Where they are.
    /** @minLength 1 */
    in?: string;
  }) => started(ctx, input.in),
});
