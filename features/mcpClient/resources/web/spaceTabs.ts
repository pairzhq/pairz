import { say } from "../../lib/web/words.ts";

// The integrations at work in a space: a section of its Plugins, after its skills (a tab of its
// own in an app without plugins).
export default {
  tools: {
    get title() {
      return say("integrations");
    },
    view: "mcp.space",
    icon: "tool",
    under: "plugins",
    order: 62,
  },
};
