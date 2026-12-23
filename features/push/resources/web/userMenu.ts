import { say } from "../../lib/web/words.ts";

// Notifications, in the person's menu.
export default {
  notifications: {
    get label() {
      return say("title");
    },
    icon: "bell",
    href: "/notifications",
    order: 20,
    tab: true,
    under: "general",
  },
};
