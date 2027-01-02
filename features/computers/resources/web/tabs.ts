import { say } from "../../lib/web/words.ts";

// Where agents work, and what they shipped: a space's Computers, with their environment as a
// section, and its Apps; the org's, those of every space.
export default {
  computer: {
    get title() {
      return say("computersTab");
    },
    view: "computer.space",
    bySpace: true,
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
    bySpace: true,
    icon: "lock",
    under: "computer",
    order: 66,
  },
  apps: {
    get title() {
      return say("apps");
    },
    view: "computer.apps",
    bySpace: true,
    icon: "globe",
    order: 70,
  },
};
