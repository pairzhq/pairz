/**
 * `plugin.before`: an org from before plugins starts with none by itself. One
 * of plugins' `upgrades`, so it runs once, before anything else does, in a
 * store with something on its record; a new org's is empty, and never runs it.
 */
import { defineAction } from "pairz";
import { before } from "../lib/start.ts";

export default defineAction({
  description: "Marks an org from before plugins: it starts with none by itself",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => await before(ctx),
});
