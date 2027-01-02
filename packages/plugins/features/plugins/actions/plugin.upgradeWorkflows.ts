/**
 * `plugin.upgradeWorkflows`: until 1.0.0-rc.135 workflows went by `board`. What plugins made says
 * it as it is now, and nobody changed it: each install's record is brought to that (lib/upgrade.ts).
 * It runs once per store, as the owner first starts with it, before anything else runs (one of
 * plugins' `upgrades`: a deploy), and logs what it changed. Safe to run again.
 */
import { defineAction } from "pairz";
import { upgraded } from "../lib/upgrade.ts";

export default defineAction({
  description: "Keeps what plugins made as nobody's change, once workflows have their name",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const done = await upgraded(ctx);
    if (done.installs || done.imports) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "plugin.upgradeWorkflows",
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
