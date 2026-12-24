/** `job_logs`: what one of the agent's background jobs wrote. */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  code: true,
  annotations: { readOnly: true },
  description: "What one of your background jobs wrote (the end of it, with tail: characters). " +
    "You're told in the chat when one you started ends, with the end of its output.",
  run: (input: {
    id: string;
    /**
     * @integer
     * @minimum 1
     */
    tail?: number;
    computer?: Computer;
  }, ctx) => on(ctx, WORK.jobsLogs, input),
});
