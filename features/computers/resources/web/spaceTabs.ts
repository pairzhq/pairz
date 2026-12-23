import { say } from "../../lib/web/words.ts";

// A space's computers and their environment: the first two of its Toolbox's tabs.
export default {
  computer: {
    get title() {
      return say("computersTab");
    },
    view: "computer.space",
    icon: "computer",
    under: "toolbox",
    order: 10,
  },
  env: {
    get title() {
      return say("environmentsTab");
    },
    view: "env.space",
    icon: "lock",
    under: "toolbox",
    order: 20,
  },
};
