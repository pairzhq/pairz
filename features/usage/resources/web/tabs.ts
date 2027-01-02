import { say } from "../../lib/web/words.ts";

// Usage, in the org's Settings: everyone's for those who pay, their own for the rest.
export default {
  usage: {
    get title() {
      return say("tab");
    },
    view: "usage.org",
    icon: "chart",
    under: "settings",
    order: 50,
    for: "org",
  },
};
