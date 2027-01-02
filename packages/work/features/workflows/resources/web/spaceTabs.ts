import { say } from "../../lib/web/words.ts";

// A space's Workflows tab (spaces' `spaceTabs`).
export default {
  workflows: {
    get title() {
      return say("tab");
    },
    view: "workflows.tab",
    icon: "check-circle",
    order: 20,
    was: "board",
  },
};
