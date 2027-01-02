/**
 * `plugin.upgradeInstalls`: until 1.0.0-rc.136 workflows went by `board`, and a space turned on what
 * the whole org had installed. Each record says now what it made as it's called, as nobody's change;
 * what a space had of the org's is an install of its own; and the app's agents that the org's
 * brought say themselves that they work everywhere (lib/upgrade.ts). It runs once per store, as the
 * owner first starts with it, before anything else runs (one of plugins' `upgrades`: a deploy), and
 * logs what it changed. Safe to run again.
 */
import { defineAction } from "pairz";
import { apart, everywhere, renamed } from "../lib/upgrade.ts";

export default defineAction({
  description: "Brings what was installed before to workflows' name and to who has it, as a list",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const done = {
      ...await renamed(ctx),
      agents: await everywhere(ctx),
      spaces: await apart(ctx),
    };
    if (Object.values(done).some((n) => n)) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "plugin.upgradeInstalls",
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
