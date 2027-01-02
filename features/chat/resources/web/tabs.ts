import { say } from "../../lib/web/words.ts";

// A space's Chats tab, and its Files: every file sent in its conversations (spaces' front end shows them).
export default {
  chats: { title: "Chats", view: "chats", icon: "chat", order: 10, for: "space" },
  files: {
    get title() {
      return say("files");
    },
    view: "chat.files",
    for: "space",
    icon: "folder",
    order: 30,
  },
};
