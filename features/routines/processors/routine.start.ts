/**
 * Starts the routines an event sets off: those of the space it happened in
 * (`spaceOf`: never another's), set to start on it, whose filter its data
 * matches, each as its own maker, carrying what led to it. It hears only the
 * event types the app names (`routineEvents`), and reads that space's few
 * routines set to start on one, so any other event costs nothing here.
 *
 * Events of one document go one after another, in order, so its runs find
 * its chat; those of different documents at once. A run is its routine's and
 * its event's: delivered again, one that went doesn't go again.
 */
import { defineProcessor, ledBy, matches } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { aboutOf, spaceOf } from "../lib/about.ts";
import { fire, heldBy } from "../lib/fire.ts";
import { keyOf } from "../lib/routines.ts";

export default defineProcessor({
  on: { resource: "routineEvents" },
  // What happened before routines heard events starts none.
  start: "now",
  // On its own authority: whoever acted starts nothing as themselves.
  as: "routines",
  key: (event) => String((event.data.doc as { _id?: unknown } | undefined)?._id ?? event.id),
  run: async (ctx, event) => {
    const space = spaceOf(ctx.resources, event);
    if (space === undefined) return;
    const routines = ctx.db.collection<Routine>("routine");
    const set = await routines.find({
      in: space,
      "schedule.on": event.type,
      paused: { $exists: false },
    }, { projection: { schedule: 1 } });
    const ids = set.flatMap((r) =>
      r.schedule.kind === "event" && matches(event.data, r.schedule.where) ? [r._id] : []
    );
    if (!ids.length) return;
    const due = await routines.find({ _id: { $in: ids } });
    const about = aboutOf(event);
    const runs = await Promise.allSettled(due.map((routine) =>
      fire(
        ctx.branch(routine._id).as({
          kind: "person",
          id: routine.by,
          in: space,
          ...ledBy(event.actor),
          ...heldBy(event.actor),
          byEvent: true,
        }),
        routine,
        {
          id: `${routine._id}@${event.id}`,
          event: event.type,
          about,
          key: keyOf(routine, about),
        },
      )
    ));
    // One that broke is tried again, by the event: the others went.
    const broke = runs.find((run) => run.status === "rejected");
    if (broke) throw broke.reason;
  },
});
