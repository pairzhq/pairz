/**
 * Pauses the routines that start at a column no card can enter anymore: it
 * was taken off its board, or the board was archived or deleted. The board
 * is read as it is now, so one brought back meanwhile pauses nothing.
 */
import { defineProcessor } from "pairz";
import type { Routine } from "pairz/features/routines/contract";
import { onBoard } from "../lib/entering.ts";
import { gone } from "../lib/gone.ts";

export default defineProcessor({
  on: ["board.updated", "board.deleted"],
  where: {
    $or: [{ changed: { $exists: false } }, { changed: "columns" }, { changed: "archived" }],
  },
  start: "now",
  // On its own authority: whoever changed the board may not be one who changes the routine.
  as: "column-actions",
  key: (event) => String((event.data.doc as { _id: string })._id),
  run: async (ctx, event) => {
    const board = event.data.doc as { _id: string; in: string };
    const routines = await ctx.db.collection<Routine>("routine").find({
      in: board.in,
      "schedule.kind": "event",
      paused: { $exists: false },
    });
    for (const routine of routines.filter((r) => onBoard(r, board._id))) {
      const why = await gone(routine, ctx);
      if (why) await ctx.call("routine.pause", { routine: routine._id, why });
    }
  },
});
