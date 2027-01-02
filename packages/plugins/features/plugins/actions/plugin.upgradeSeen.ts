/**
 * `plugin.upgradeSeen`: until 1.0.0-rc.135 a space turned on what the whole org had installed, for
 * a workflow and routines of its own. An install is for the spaces on its list now, so each of
 * those is that space's own install, with all it has, and the org's is for the other spaces; and
 * the app's agents that the org's plugins brought say themselves that they work everywhere
 * (lib/upgrade.ts). It runs once per store, as the owner first starts with it, before anything else
 * runs (one of plugins' `upgrades`: a deploy), and logs what it changed. Safe to run again.
 */
import { defineAction } from "pairz";
import { apart, everywhere } from "../lib/upgrade.ts";

export default defineAction({
  description: "Makes what each space had of the org's plugins that space's own install",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const agents = await everywhere(ctx);
    const spaces = await apart(ctx);
    if (spaces || agents) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "plugin.upgradeSeen",
        spaces,
        agents,
        at: new Date().toISOString(),
      }));
    }
    return { spaces, agents };
  },
});
