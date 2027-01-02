import { say } from "../../lib/web/words.ts";

// What agents remember in a space: a tab of its own, after its Apps.
export default {
  memories: {
    get title() {
      return say("memories");
    },
    view: "memories",
    for: "space",
    icon: "brain",
    order: 80,
  },
};
