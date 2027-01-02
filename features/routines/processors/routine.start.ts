/**
 * Starts the routines an event sets off: those that run in a space that sees
 * what it's about (`seenOf`), set to start on it, whose filter its data
 * matches, each once, in the first such space (`placeFor`), as its own maker,
 * carrying what led to it. It hears only the
 * event types the app names (`routineEvents`), and reads those spaces' few
 * routines set to start on one, so any other event costs nothing here.
 *
 * Events of one document go one after another, in order, so its runs find
 * its chat; those of different documents at once. A run is its routine's and
 * its event's: delivered again, one that went doesn't go again.
 */
import { defineProcessor, ledBy, matches } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { aboutOf, seenOf } from "../lib/about.ts";
import { fire, heldBy } from "../lib/fire.ts";
import { placeFor, spacesInUse } from "../lib/places.ts";
import { ALL, spacesOn } from "../../spaces/contract.ts";

export default defineProcessor({
  on: { resource: "routineEvents" },
  // What happened before routines heard events starts none.
  start: "now",
  // On its own authority: whoever acted starts nothing as themselves.
  as: "routines",
  key: (event) => String((event.data.doc as { _id?: unknown } | undefined)?._id ?? event.id),
  run: async (ctx, event) => {
    const happened = await seenOf(ctx, event);
    if (!happened) return;
    const { seen } = happened;
    const set = await ctx.db.collection<Routine>("routine").find({
      ...(seen.includes(ALL) ? {} : { in: { $in: [...spacesOn(seen), ALL] } }),
      "schedule.on": event.type,
      paused: { $exists: false },
    });
    const matching = set.filter(({ schedule }) =>
      schedule.kind === "event" && matches(event.data, schedule.where)
    );
    if (!matching.length) return;
    let inUse: Promise<string[]> | undefined;
    const due = (await Promise.all(matching.map(async (routine) => ({
      routine,
      place: await placeFor(routine, happened, () => inUse ??= spacesInUse(ctx)),
    })))).flatMap(({ routine, place }) => place === undefined ? [] : [{ routine, place }]);
    const about = aboutOf(event);
    const runs = await Promise.allSettled(due.map(({ routine, place }) =>
      fire(
        ctx.branch(routine._id).as({
          kind: "person",
          id: routine.by,
          in: place,
          ...ledBy(event.actor),
          ...heldBy(event.actor),
          byEvent: true,
        }),
        routine,
        {
          id: `${routine._id}@${event.id}`,
          event: event.type,
          about,
        },
        place,
      )
    ));
    // One that broke is tried again, by the event: the others went.
    const broke = runs.find((run) => run.status === "rejected");
    if (broke) throw broke.reason;
  },
});
