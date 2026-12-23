import { say } from "../../lib/web/words.ts";

// What agents remember in a space: a tab of its own, after its Toolbox.
export default {
  memories: {
    get title() {
      return say("memories");
    },
    view: "memories",
    icon: "brain",
    order: 80,
  },
};
