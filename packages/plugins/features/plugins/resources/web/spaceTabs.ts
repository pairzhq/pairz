import { say } from "../../lib/web/words.ts";

// What a space's agents know: its plugins, with its skills and its integrations as sections
// (their features put them `under` this one).
export default {
  plugins: {
    get title() {
      return say("tab");
    },
    view: "plugins.space",
    icon: "gift",
    order: 60,
  },
};
