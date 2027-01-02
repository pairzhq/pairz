import { say } from "../../lib/web/words.ts";

// A space's Documents tab (spaces' `tabs`).
export default {
  documents: {
    get title() {
      return say("tab");
    },
    view: "documents",
    for: "space",
    icon: "file",
    order: 30,
  },
};
