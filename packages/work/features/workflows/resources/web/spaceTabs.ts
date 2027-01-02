import { say } from "../../lib/web/words.ts";

// A space's Board tab (spaces' `spaceTabs`).
export default {
  board: {
    get title() {
      return say("tab");
    },
    view: "boards.tab",
    icon: "check-circle",
    order: 20,
  },
};
