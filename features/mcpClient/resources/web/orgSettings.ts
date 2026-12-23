import { say } from "../../lib/web/words.ts";

// Manage organization → Integrations: what's installed for everyone (its owners and admins change it).
export default {
  integrations: {
    get title() {
      return say("integrations");
    },
    view: "mcp.org",
    icon: "tool",
    order: 25,
    // Everyone in the org sees what's installed for them; only owners and admins change it.
    roles: ["owner", "admin", "finance", "member"],
  },
};
