/**
 * `edit_file`: text that occurs once in a file of the space's folder,
 * replaced; writes wait for a yes, unless it's been given.
 */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on, preview } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  description: "Changes a file in this space's folder: replaces text that occurs exactly once in " +
    "it (old) with new text.",
  run: (input: {
    /** @minLength 1 */
    path: string;
    /** @minLength 1 */
    old: string;
    new: string;
    computer?: Computer;
  }, ctx) =>
    on(ctx, WORK.filesEdit, input, {
      kind: "writes",
      detail: `edit ${input.path}`,
      preview: preview([
        ...input.old.split("\n").map((line) => `- ${line}`),
        ...input.new.split("\n").map((line) => `+ ${line}`),
      ].join("\n")),
    }),
});
