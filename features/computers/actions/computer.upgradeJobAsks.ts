/**
 * `computer.upgradeJobAsks`: what each job still going was started for (its `trigger`), on jobs
 * kept before they said so, for the turn its end wakes to answer it: what the run that started it
 * answered, or, with no answer yet, what its id names (`<message>:<agent>`). A job no run started
 * (an old watch's) was for nobody's question, and stays so.
 *
 * It runs once per store, as the owner first starts with it, before anything else runs (one of
 * computers' `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/computer.upgradeJobAsks`), with `dryRun` to see first how many. Safe
 * to run again.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { isMaintenance } from "../../maintenance/contract.ts";
import type { Message } from "../../chat/contract.ts";
import type { Job } from "../collections/job.ts";

export default defineAction({
  description: "Says on each job still going what it was started for",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says how many.
    dryRun?: boolean;
  }) => {
    const { db } = ctx.as();
    const jobs = db.collection<Job>("job");
    const going = await jobs.find({
      ended: { $exists: false },
      trigger: { $exists: false },
      run: { $exists: true },
    });
    for (const { _id, run, agent } of input.dryRun ? [] : going) {
      const answer = await db.collection<Message>("message").findOne({ _id: `${run}:reply` });
      const trigger = answer?.replyTo ?? run!.slice(0, run!.lastIndexOf(`:${agent}`));
      await jobs.updateOne({ _id }, { $set: { trigger } });
    }
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (going.length || ctx.actor) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "computer.upgradeJobAsks",
        dryRun: input.dryRun === true,
        jobs: going.length,
        at: new Date().toISOString(),
      }));
    }
    return { jobs: going.length };
  },
});
