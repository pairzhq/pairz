/** `turn.requested`: an agent is to take a turn in a thread, started by a message (its trigger). */
import { defineEvent } from "../../../runtime/mod.ts";

export default defineEvent<{
  thread: string;
  agent: string;
  // The message it answers.
  trigger: string;
  // Agent messages in a row before the trigger (see the chat resource's maxHops).
  /** @integer */
  hops: number;
  // Open, as it always was: a field more is kept.
  [field: string]: unknown;
}>({ description: "An agent is to take a turn in a thread, because of a message" });
