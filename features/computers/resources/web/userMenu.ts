import { say } from "../../lib/web/words.ts";

// Computers, in the person's Settings: a tab of Toolbox, after Integrations (`/computers`).
export default {
  computers: {
    get label() {
      return say("computersTab");
    },
    icon: "computer",
    href: "/computers",
    order: 20,
    tab: true,
    under: "toolbox",
  },
};
