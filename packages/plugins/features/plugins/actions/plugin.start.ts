/**
 * `plugin.start`: installs what a new org starts with (lib/start.ts), or goes
 * on with it. Time calls it, as the org's runtime opens, and code may again;
 * once it's done it changes nothing.
 */
import { defineAction } from "pairz";
import { start } from "../lib/start.ts";

export default defineAction({
  description: "Installs the plugin a new org starts with: a partner's, or the app's",
  // No `allow`: only the system calls it.
  run: async (ctx, _: Record<string, never>) => await start(ctx),
});
