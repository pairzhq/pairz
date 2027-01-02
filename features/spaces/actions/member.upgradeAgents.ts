/**
 * `member.upgradeAgents`: until 1.0.0-rc.135 an agent was a member of each space it worked in, and
 * every new space was given the org's. Each says where it works in its own list now
 * (lib/agents-upgrade.ts): the lists are made from those memberships, which go. It runs once per
 * store, as the owner first starts with it, before anything else runs (one of spaces' `upgrades`: a
 * deploy), and logs what it changed. Safe to run again.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { listed } from "../lib/agents-upgrade.ts";

export default defineAction({
  description: "Makes each agent's list of where it works from its memberships, which go",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const done = await listed(ctx.as());
    if (done.seats || done.agents.length) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "member.upgradeAgents",
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
