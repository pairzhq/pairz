import { say } from "../../lib/web/words.ts";

export default {
  whatsapp: {
    get title() {
      return say("tab");
    },
    view: "whatsapp.space",
    icon: "chat-round",
    under: "settings",
    get group() {
      return say("group");
    },
    order: 40,
  },
};
