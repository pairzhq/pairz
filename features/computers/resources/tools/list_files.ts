/** `list_files`: a directory in the space's folder. */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  code: true,
  annotations: { readOnly: true },
  description:
    "Lists a directory in this space's folder (path relative to it; default: the folder).",
  run: (input: { path?: string; computer?: Computer }, ctx) => on(ctx, WORK.filesList, input),
});
