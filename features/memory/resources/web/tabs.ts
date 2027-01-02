import { say } from "../../lib/web/words.ts";

// What agents remember in a space, or the org: a tab of its own, after its Apps.
export default {
  memories: {
    get title() {
      return say("memories");
    },
    view: "memories",
    bySpace: true,
    icon: "note",
    order: 80,
  },
};
