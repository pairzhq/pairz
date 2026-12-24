import { say } from "../../lib/web/words.ts";

// Manage organization → Plugins: what's installed for every space, by those who run the org.
export default {
  plugins: {
    get title() {
      return say("tab");
    },
    view: "plugins.org",
    icon: "gift",
    order: 26,
    roles: ["owner", "admin"],
  },
};
