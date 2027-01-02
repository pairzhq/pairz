import { say } from "../../lib/web/words.ts";

// Where agents work, and what they shipped: a space's Computers, with their variables as a
// section, and its Apps; the org's, those of every space.
export default {
  computer: {
    get title() {
      return say("computersTab");
    },
    view: "computer.space",
    several: true,
    bySpace: true,
    icon: "computer",
    order: 65,
    // What opened first there.
    was: "toolbox",
  },
  env: {
    get title() {
      return say("variablesTab");
    },
    view: "env.space",
    several: true,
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
    several: true,
    bySpace: true,
    icon: "globe",
    order: 70,
  },
};
