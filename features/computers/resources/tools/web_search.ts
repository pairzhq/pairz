/** `web_search`: the top results of a web search, run on the computer. */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  code: true,
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  annotations: { readOnly: true, openWorld: true },
  description: "Searches the web: the top results, each a title, link and snippet. Open one with " +
    "the browser to read it.",
  run: (input: {
    /** @minLength 1 */
    query: string;
    /**
     * @integer
     * @minimum 1
     * @maximum 20
     */
    limit?: number;
    computer?: Computer;
  }, ctx) => on(ctx, WORK.search, input),
});
