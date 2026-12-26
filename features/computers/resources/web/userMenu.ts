import { say } from "../../lib/web/words.ts";

// Computers, a tab of the person's Settings, after Integrations (`/computers`).
export default {
  computers: {
    get label() {
      return say("computersTab");
    },
    icon: "computer",
    href: "/computers",
    order: 40,
    tab: true,
    was: "toolbox",
  },
};
