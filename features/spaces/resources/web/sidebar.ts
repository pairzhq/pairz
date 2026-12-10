import { say } from "../../lib/web/words.ts";

export default {
  invitations: { view: "invitations", order: 3, rail: "invitations.rail" },
  spaces: {
    get title() {
      return say("spacesGroup");
    },
    view: "web.spaces",
    order: 10,
    rail: "spaces.rail",
  },
};
