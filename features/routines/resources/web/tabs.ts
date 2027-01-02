import { say } from "../../lib/web/words.ts";

// The Routines tab, of a space and of the org (spaces' `tabs`).
export default {
  routines: {
    get title() {
      return say("tab");
    },
    view: "routines",
    several: true,
    bySpace: true,
    icon: "refresh",
    order: 50,
  },
};
