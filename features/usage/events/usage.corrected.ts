/** A use's cost or price put right (`usage.correct`): the entry it corrects, and why. */
import { defineEvent } from "../../../runtime/mod.ts";

export default defineEvent<{ entry: string; reason?: string }>({
  description: "What a use cost or was charged, put right: its own entry holds the difference",
});
