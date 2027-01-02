import { say } from "../../lib/web/words.ts";

export default {
  overview: {
    get title() {
      return say("overview");
    },
    view: "org.overview",
    icon: "building",
    order: 0,
    for: "org",
  },
  members: {
    get title() {
      return say("members");
    },
    view: "members",
    icon: "users",
    order: 85,
    bySpace: true,
    roles: ["owner", "admin", "finance", "member"],
  },
  // Settings: what the place itself is, then what other front ends set there, in a menu beside them.
  settings: {
    get title() {
      return say("settings");
    },
    icon: "settings",
    order: 90,
    menu: "side",
  },
  general: {
    get title() {
      return say("general");
    },
    view: "space.settings",
    icon: "settings",
    under: "settings",
    order: 10,
    for: "space",
  },
  about: {
    get title() {
      return say("aboutLabel");
    },
    view: "org.about",
    icon: "info",
    under: "settings",
    order: 10,
    for: "org",
  },
};
