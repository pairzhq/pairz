/**
 * `board.upgradeStages`: until rc.125 a column's stage of work was guessed
 * from its name each time it was read. Now each column keeps its own
 * (`stage`), so this says it for those there already, once: from the name it
 * has, else from the one it was made with (its id). An editor of the space
 * changes it since, in the column's menu.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (workflows' `upgrades`: a deploy), and logs how many workflows it
 * changed.
 */
import { defineAction } from "pairz";
import type { Workflow } from "../contract.ts";
import { stageFrom } from "../lib/columns.ts";

export default defineAction({
  description: "Says the stage of work each column from before stands for",
  run: async (ctx) => {
    const workflows = ctx.as().db.collection<Workflow>("workflow");
    const old = await workflows.find({ "columns.stage": { $exists: false } }, {
      projection: { columns: 1 },
    });
    for (const { _id, columns } of old) {
      await workflows.updateOne({ _id }, {
        $set: {
          columns: columns.map((c) => ({ ...c, stage: c.stage ?? stageFrom(c.name, c.id) })),
        },
      });
    }
    if (old.length) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "board.upgradeStages",
        workflows: old.length,
        at: new Date().toISOString(),
      }));
    }
    return { workflows: old.length };
  },
});
