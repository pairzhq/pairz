import { say } from "../../lib/web/words.ts";

// The Workflows tab, of a space and of the org (spaces' `tabs`).
export default {
  workflows: {
    get title() {
      return say("tab");
    },
    view: "workflows.tab",
    several: true,
    bySpace: true,
    icon: "check-circle",
    order: 20,
    was: "board",
  },
};
