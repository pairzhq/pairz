import { say } from "../../lib/web/words.ts";

// What a space's agents know, or every space's: its plugins, with its skills and its integrations
// as sections (their features put them `under` this one).
export default {
  plugins: {
    get title() {
      return say("tab");
    },
    view: "plugins.place",
    icon: "gift",
    order: 60,
    bySpace: true,
    roles: ["owner", "admin", "finance", "member"],
  },
};
