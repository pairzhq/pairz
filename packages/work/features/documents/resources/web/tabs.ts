import { say } from "../../lib/web/words.ts";

// The Documents tab, of a space and of the org (spaces' `tabs`).
export default {
  documents: {
    get title() {
      return say("tab");
    },
    view: "documents",
    several: true,
    bySpace: true,
    icon: "file",
    order: 30,
  },
};
