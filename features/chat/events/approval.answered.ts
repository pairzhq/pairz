/**
 * `approval.answered`: a person answered what a run with no agent waits on (a
 * tool a routine calls itself, chat's `ask`): whoever runs it goes on from
 * here. An agent's turn hears its answer in the conversation instead.
 */
import { defineEvent } from "../../../runtime/mod.ts";

export default defineEvent<{
  approval: string;
  // The run that waits, and its call that asked.
  run: string;
  call: string;
  allowed: boolean;
}>({ description: "A person answered what a run with no agent waits on" });
