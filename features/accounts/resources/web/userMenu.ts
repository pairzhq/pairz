import { say } from "../../lib/web/words.ts";

// Your AI, in the person's menu: a tab of Settings.
export default {
  accounts: {
    get label() {
      return say("title");
    },
    icon: "sparkles",
    href: "/accounts",
    order: 10,
    tab: true,
  },
};
