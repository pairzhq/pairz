/**
 * `routine.fire`: what time calls, as the routine's maker (whoever set its
 * timer: always its maker), once per occurrence, however many spaces it runs
 * in: those on its list then (lib/places.ts). Nobody calls it from
 * outside. A routine gone or paused since (its timer outlived it) does
 * nothing, and its timer goes.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { start } from "../lib/fire.ts";
import { placesOf } from "../lib/places.ts";
import { type ById, timerOf, timing } from "../lib/routines.ts";

export default defineAction({
  description: "Runs a routine when its time comes (time calls it)",
  run: async (ctx, { routine }: ById) => {
    // Its maker may no longer see it (they left): it's read as the system, and says so when it runs.
    const found = await ctx.as().db.collection<Routine>("routine").findOne({ _id: routine });
    if (!found || found.paused) {
      await ctx.as().unschedule(timerOf(routine));
      return { skipped: found ? "paused" : "gone" };
    }
    const due = ctx.scheduled?.at;
    const { next } = timing(found.schedule, Date.now(), found.since);
    await ctx.as().db.collection("routine").updateOne(
      { _id: routine },
      next ? { $set: { next } } : { $unset: { next: "" } },
    );
    return await start(ctx, found, {
      id: due ? `${routine}@${due}` : `${routine}@${crypto.randomUUID()}`,
      ...(due ? { due } : {}),
    }, await placesOf(found, ctx.as()));
  },
});
