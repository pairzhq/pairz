import { say } from "../../lib/web/words.ts";

// Where a space's agents work, and what they shipped: its Computers, with their environment as a
// section, and its Apps.
export default {
  computer: {
    get title() {
      return say("computersTab");
    },
    view: "computer.space",
    for: "space",
    icon: "computer",
    order: 65,
    // What opened first there.
    was: "toolbox",
  },
  env: {
    get title() {
      return say("environmentsTab");
    },
    view: "env.space",
    for: "space",
    icon: "lock",
    under: "computer",
    order: 66,
  },
  apps: {
    get title() {
      return say("apps");
    },
    view: "computer.apps",
    for: "space",
    icon: "globe",
    order: 70,
  },
};
