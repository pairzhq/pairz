import { say } from "../../lib/web/words.ts";

// A space's Routines tab (spaces' `tabs`).
export default {
  routines: {
    get title() {
      return say("tab");
    },
    view: "routines",
    for: "space",
    icon: "refresh",
    order: 50,
  },
};
