/**
 * `computer.upgradeAsks`: what computers asked and what was let there, as
 * they kept it before chat kept every ask, kept as chat keeps it now (see
 * lib/upgrade.ts). It runs by itself once, as the runtime first starts
 * with it (computers' `computer.upgradeAsks` schedule: a deploy), and
 * operators call it (`POST /maintenance/actions/computer.upgradeAsks`), with
 * `dryRun` to see first what it would change. Safe to run again: it logs one
 * line of counts each time it changes something (or, called, always).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { isMaintenance } from "../../interfaces/maintenance/contract.ts";
import { upgradeAsks } from "../lib/upgrade.ts";

export default defineAction({
  description: "Keeps computers' old asks and yeses as chat keeps them",
  allow: isMaintenance,
  run: (ctx, input: {
    // Only reads, and says what it would change: how many, and which.
    dryRun?: boolean;
  }) =>
    upgradeAsks(ctx, {
      dryRun: input.dryRun === true,
      // On its own, on a deploy: it says what it did, and nothing when there was nothing to do.
      quiet: ctx.scheduled !== undefined,
    }),
});
