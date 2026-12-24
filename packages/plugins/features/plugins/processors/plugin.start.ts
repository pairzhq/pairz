/**
 * What a new org starts with, when it's installed in a space: as soon as
 * there's one (lib/start.ts). On the app's own authority; from when the
 * feature starts, since an org from before has nothing to start.
 */
import { defineProcessor } from "pairz";
import { start } from "../lib/start.ts";

export default defineProcessor({
  on: "space.created",
  as: "plugin-start",
  start: "now",
  key: () => "org",
  run: (ctx) => start(ctx),
});
