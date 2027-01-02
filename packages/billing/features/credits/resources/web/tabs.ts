import { say } from "../../lib/web/words.ts";

// Billing, in the org's Settings, at `/org?tab=billing`.
export default {
  billing: {
    get title() {
      return say("tab");
    },
    view: "billing.org",
    icon: "credit-card",
    under: "settings",
    order: 40,
    for: "org",
    roles: ["owner", "admin"],
  },
};
