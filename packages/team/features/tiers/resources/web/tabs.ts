import { say } from "../../lib/web/say.ts";

// The org's models, and the agents every space starts with: in its Settings, at `/org?tab=models`.
export default {
  models: {
    get title() {
      return say("tab");
    },
    view: "tiers.org",
    icon: "sparkles",
    under: "settings",
    order: 30,
    for: "org",
    roles: ["owner", "admin", "finance", "member"],
  },
};
