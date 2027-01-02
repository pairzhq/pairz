// Partner, in the Settings of an org that's a partner, for who runs it.
import { say } from "../../lib/web/words.ts";

export default {
  partner: {
    get title() {
      return say("partner");
    },
    view: "partner.org",
    icon: "users",
    under: "settings",
    order: 60,
    for: "org",
    roles: ["owner", "admin"],
    when: "partner.is",
  },
};
