import { say } from "../../lib/web/words.ts";

// A space's skills, and the org's: a section of Plugins (a tab of its own in an app without plugins).
export default {
  skills: {
    get title() {
      return say("tab");
    },
    view: "skills",
    bySpace: true,
    icon: "sparkles",
    under: "plugins",
    order: 61,
  },
};
