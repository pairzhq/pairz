import { say } from "../../lib/web/words.ts";

// The integrations at work in a space: a tab of its Toolbox, after its computers.
export default {
  tools: {
    get title() {
      return say("integrations");
    },
    view: "mcp.space",
    icon: "tool",
    order: 30,
    under: "toolbox",
  },
};
