import { say } from "../../lib/web/words.ts";

// A space's Routines tab (spaces' `spaceTabs`).
export default {
  routines: {
    get title() {
      return say("tab");
    },
    view: "routines",
    icon: "refresh",
    order: 50,
  },
};
