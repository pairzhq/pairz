import { say } from "../../lib/web/words.ts";

export default {
  view: "space.panel",
  on: ["thread"],
  get title() {
    return say("space");
  },
};
