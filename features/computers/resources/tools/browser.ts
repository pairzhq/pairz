/**
 * `browser`: the agent's own browser on its person's computer, one to ten
 * actions a call (lib/browser.ts says each).
 */
import type { Infer } from "../../../../runtime/mod.ts";
import { tool } from "../../../chat/contract.ts";
import { type browserActionSchema, browserDescription } from "../../lib/browser.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  literal: ["actions"],
  description: browserDescription,
  run: (input: {
    /**
     * @minItems 1
     * @maxItems 10
     */
    actions: Infer<typeof browserActionSchema>[];
    /** Shown: on your person's screen, for them to watch or use. Default: as it was. */
    window?: "hidden" | "shown";
    computer?: Computer;
  }, ctx) => on(ctx, WORK.browser, input),
});
