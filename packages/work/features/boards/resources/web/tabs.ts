import { say } from "../../lib/web/words.ts";

// A space's Board tab (spaces' `tabs`).
export default {
  board: {
    get title() {
      return say("tab");
    },
    view: "boards.tab",
    for: "space",
    icon: "check-circle",
    order: 20,
  },
};
