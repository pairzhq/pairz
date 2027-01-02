/**
 * `routine.upgradeLast`: until rc.134 how a routine last went was looked up in its runs each time a
 * list showed it. Now its latest run in each place says so itself (`last`), so this marks those
 * there already, once. It runs as the owner first starts with it, before anything else runs
 * (routines' `upgrades`: a deploy), and logs how many it marked.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { RoutineRun } from "../collections/routineRun.ts";

export default defineAction({
  description: "Marks the latest run of each routine from before, in each place it ran",
  run: async (ctx) => {
    const system = ctx.as();
    const runs = system.db.collection<RoutineRun>("routineRun");
    // Marks from before the release before was gone back to say what was latest then.
    await runs.updateMany({ last: true }, { $unset: { last: "" } });
    const started = { times: { $exists: false } };
    const routines = await runs.aggregate<{ _id: string }>([
      { $match: started },
      { $group: { _id: "$routine" } },
    ]);
    let marked = 0;
    for (const { _id: routine } of routines) {
      const latest = await runs.aggregate<{ _id: string; at: string }>([
        { $match: { routine, ...started } },
        { $group: { _id: "$in", at: { $max: "$at" } } },
      ]);
      for (const { _id: place, at } of latest) {
        await runs.updateOne({ routine, in: place, at, ...started }, {
          $set: { last: true },
        });
        marked++;
      }
    }
    if (marked) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "routine.upgradeLast",
        runs: marked,
        at: new Date().toISOString(),
      }));
    }
    return { runs: marked };
  },
});
