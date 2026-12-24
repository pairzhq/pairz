import { say } from "../../lib/web/words.ts";

// A space's plugins: a tab of its Toolbox, after its integrations and skills.
export default {
  plugins: {
    get title() {
      return say("tab");
    },
    view: "plugins.space",
    icon: "gift",
    under: "toolbox",
    order: 50,
  },
};
