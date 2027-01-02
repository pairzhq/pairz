/**
 * `routine.resume`, by its maker or who manages all its spaces: its timer is
 * set again, as its maker, from now; a once whose time has passed needs a
 * new one first. One that events start hears them again,
 * if what it answers to is still there (its event's `gone`).
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { arm, asked, type ById, editable, invalid, started, timing } from "../lib/routines.ts";

export default defineAction({
  description: "Resumes a paused routine: it runs on its schedule again, from now",
  allow: people,
  run: async (ctx, { routine }: ById) => {
    asked(ctx);
    const found = await editable(ctx, routine);
    if (!found.paused) return { routine, ...(found.next ? { next: found.next } : {}) };
    await started(ctx, found.in, found.schedule);
    const when = timing(found.schedule);
    if (!when.next && found.schedule.kind !== "event") {
      throw invalid("Its time has passed: give it a new one to resume it.");
    }
    await ctx.db.collection("routine").updateOne({ _id: routine }, {
      $set: when,
      $unset: { paused: "", pausedFor: "" },
    });
    await arm(ctx, found);
    return { routine, ...when };
  },
});
