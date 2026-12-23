import { say } from "../../lib/web/words.ts";

// A space's Documents tab (spaces' `spaceTabs`).
export default {
  documents: {
    get title() {
      return say("tab");
    },
    view: "documents",
    icon: "file",
    order: 30,
  },
};
