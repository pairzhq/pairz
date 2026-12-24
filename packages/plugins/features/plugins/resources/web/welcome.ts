import { say } from "../../lib/web/words.ts";

// Chat's welcome, for everyone: what the org started with, whichever plugin that is.
export default {
  plugins: {
    get title() {
      return say("welcomeTitle");
    },
    get description() {
      return say("welcomeAbout");
    },
    view: "plugins.welcome",
    order: 10,
  },
};
