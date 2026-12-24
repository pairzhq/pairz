/**
 * `write_file`: a whole file written in the space's folder; writes wait for
 * a yes, unless it's been given.
 */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on, preview } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  description: "Writes a whole file in this space's folder, making its directories.",
  run: (input: {
    /** @minLength 1 */
    path: string;
    content: string;
    encoding?: "utf8" | "base64";
    computer?: Computer;
  }, ctx) =>
    on(ctx, WORK.filesWrite, input, {
      kind: "writes",
      detail: `write ${input.path}`,
      ...(input.encoding === "base64" ? {} : { preview: preview(input.content) }),
    }),
});
