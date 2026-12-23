import { say } from "../../lib/web/words.ts";

// Integrations, in the person's Settings: the first of Toolbox's tabs (`/settings/connected-tools`).
export default {
  "connected-tools": {
    get label() {
      return say("integrations");
    },
    icon: "tool",
    href: "/connected-tools",
    order: 10,
    tab: true,
    under: "toolbox",
  },
};
