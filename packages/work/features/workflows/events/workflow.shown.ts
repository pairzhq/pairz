import { defineEvent } from "pairz";

/** Who sees a workflow changed: `was`, then `now`. What goes with it (its columns' actions) follows. */
export default defineEvent<{ workflow: string; was: string[]; now: string[] }>({
  description: "Who sees a workflow changed",
});
