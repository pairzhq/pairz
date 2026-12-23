import { say } from "../../lib/web/words.ts";

// The computer, then what goes with it: its environment (and the apps', apps/web.tsx).
export default {
  computer: {
    title: "Computer",
    view: "computer.space",
    icon: "computer",
    order: 40,
    own: "Computers",
  },
  env: { title: "Environment", view: "env.space", icon: "lock", under: "computer", order: 10 },
  // What its computers serve, one row each: an app's preview and where it's published.
  apps: {
    get title() {
      return say("apps");
    },
    view: "computer.apps",
    icon: "globe",
    order: 35,
  },
};
