/** `list_jobs`: the agent's background jobs in this space, on one of its computers. */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  code: true,
  annotations: { readOnly: true },
  description: "Your background jobs in this space, on one of its computers: running and " +
    "finished. You're told in the chat when one you started ends: there's no need to look " +
    "here to see whether it's done.",
  run: (input: { computer?: Computer }, ctx) => on(ctx, WORK.jobsList, input),
});
