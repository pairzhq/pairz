import { say } from "../../lib/web/words.ts";

// A space's Workflows tab (spaces' `tabs`).
export default {
  workflows: {
    get title() {
      return say("tab");
    },
    view: "workflows.tab",
    for: "space",
    icon: "check-circle",
    order: 20,
    was: "board",
  },
};
