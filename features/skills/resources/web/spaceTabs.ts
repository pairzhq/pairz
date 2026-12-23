import { say } from "../../lib/web/words.ts";

// A space's skills: the last of its Toolbox's tabs.
export default {
  skills: {
    get title() {
      return say("tab");
    },
    view: "skills",
    icon: "sparkles",
    under: "toolbox",
    order: 40,
  },
};
