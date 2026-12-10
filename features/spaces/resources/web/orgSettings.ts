import { say } from "../../lib/web/words.ts";

export default {
  about: {
    get title() {
      return say("aboutLabel");
    },
    view: "org.about",
    icon: "info",
    order: 10,
  },
  members: {
    get title() {
      return say("members");
    },
    view: "org.members",
    icon: "users",
    order: 20,
    roles: ["owner", "admin", "finance", "member"],
  },
};
