import { say } from "../../lib/web/words.ts";

export default {
  // Settings: the space itself ("General"), then its sections, in a menu beside them.
  settings: {
    get title() {
      return say("settings");
    },
    view: "space.settings",
    icon: "settings",
    order: 90,
    get own() {
      return say("general");
    },
    menu: "side",
  },
  members: {
    get title() {
      return say("members");
    },
    view: "space.members",
    icon: "users",
    under: "settings",
    order: 10,
  },
};
