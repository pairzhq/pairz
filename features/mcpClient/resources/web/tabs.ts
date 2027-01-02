import { say } from "../../lib/web/words.ts";

// The integrations at work in a space, or installed for the whole org: a section of its Plugins,
// after its skills (a tab of its own in an app without plugins).
export default {
  tools: {
    get title() {
      return say("integrations");
    },
    view: "mcp.place",
    bySpace: true,
    icon: "tool",
    under: "plugins",
    order: 62,
    roles: ["owner", "admin", "finance", "member"],
    was: "integrations",
  },
};
