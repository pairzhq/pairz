/**
 * `routine.go`: one of the runs a routine in several spaces started (`start`, lib/fire.ts), in one
 * of them, as whom the others are. Nobody calls it from outside. A routine gone or paused
 * meanwhile, or that no longer runs there, does nothing.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { fire } from "../lib/fire.ts";
import { placesOf } from "../lib/places.ts";

export default defineAction({
  description: "Runs a routine in one of its spaces (the runs of the others go on their own)",
  run: async (ctx, { routine, in: place, start }: {
    routine: string;
    in: string;
    start: { id: string; due?: string; by?: string; number: number };
  }) => {
    const found = await ctx.as().db.collection<Routine>("routine").findOne({ _id: routine });
    if (!found) return { skipped: "gone" };
    // One asked for now runs paused or not.
    if (start.due && found.paused) return { skipped: "paused" };
    if (!(await placesOf(found, ctx.as())).includes(place)) return { skipped: "left" };
    return await fire(ctx, found, start, place);
  },
});
