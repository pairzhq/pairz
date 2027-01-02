import { say } from "../../lib/web/words.ts";

// A space's skills: a section of its Plugins (a tab of its own in an app without plugins).
export default {
  skills: {
    get title() {
      return say("tab");
    },
    view: "skills",
    for: "space",
    icon: "sparkles",
    under: "plugins",
    order: 61,
  },
};
