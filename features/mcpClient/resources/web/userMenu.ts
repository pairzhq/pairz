import { say } from "../../lib/web/words.ts";

// Integrations, a tab of the person's Settings (`/settings/connected-tools`).
export default {
  "connected-tools": {
    get label() {
      return say("integrations");
    },
    icon: "tool",
    href: "/connected-tools",
    order: 30,
    tab: true,
    was: "toolbox",
  },
};
