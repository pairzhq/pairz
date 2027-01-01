/**
 * `board.upgradeDone`: until 1.0.0-rc.132 a finished card went to the bottom
 * of its column. Now it goes on top, so this turns the finished columns there
 * already: the cards that changed last first, by when each did. A place someone
 * gave a card by hand looks the same as one it was dropped at on the way in, so
 * it isn't kept.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (boards' `upgrades`: a deploy), and logs how many columns it
 * turned.
 */
import { defineAction } from "pairz";
import type { Board } from "../contract.ts";
import { turned } from "../lib/load.ts";

export default defineAction({
  description: "Puts the latest cards of each finished column from before first",
  run: async (ctx) => {
    const system = ctx.as();
    const boards = await system.db.collection<Board>("board").find({}, {
      projection: { in: 1, columns: 1 },
    });
    let columns = 0;
    for (const board of boards) {
      for (const column of board.columns.filter((c) => c.stage === "done")) {
        if (await system.transaction((tx) => turned(tx, board, column.id))) columns++;
      }
    }
    if (columns) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "board.upgradeDone",
        columns,
        at: new Date().toISOString(),
      }));
    }
    return { columns };
  },
});
