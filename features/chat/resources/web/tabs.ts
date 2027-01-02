import { say } from "../../lib/web/words.ts";

// A space's Chats tab, or the org's, and its Files: every file sent in its conversations (spaces' front end shows them).
export default {
  chats: {
    get title() {
      return say("chats");
    },
    view: "chats",
    several: true,
    bySpace: true,
    icon: "chat",
    order: 10,
  },
  files: {
    get title() {
      return say("files");
    },
    view: "chat.files",
    several: true,
    bySpace: true,
    icon: "folder",
    order: 30,
  },
};
