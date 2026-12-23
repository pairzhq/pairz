import { say } from "../../lib/web/words.ts";

// The API tab, on each space's page (with spaces' front end).
export default {
  api: {
    get title() {
      return say("tab");
    },
    view: "api.keys",
    icon: "terminal",
    under: "settings",
    order: 50,
  },
};
