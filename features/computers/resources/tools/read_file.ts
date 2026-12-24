/** `read_file`: a file in the space's folder, in parts when it's large. */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  code: true,
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  annotations: { readOnly: true },
  description: "Reads a file in this space's folder (text; base64 when it isn't). Large files " +
    "come in parts: offset and length, in bytes.",
  run: (input: {
    /** @minLength 1 */
    path: string;
    /**
     * @integer
     * @minimum 0
     */
    offset?: number;
    /**
     * @integer
     * @minimum 1
     */
    length?: number;
    computer?: Computer;
  }, ctx) => on(ctx, WORK.filesRead, input),
});
