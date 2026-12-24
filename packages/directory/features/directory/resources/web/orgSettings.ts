// The org page's Partner section, in an org that's a partner, for who runs it.
import { say } from "../../lib/web/words.ts";

export default {
  partner: {
    get title() {
      return say("partner");
    },
    view: "partner.org",
    icon: "users",
    order: 35,
    roles: ["owner", "admin"],
    when: "partner.is",
  },
};
