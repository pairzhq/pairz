/**
 * `routine.run`: runs a routine now, by its maker or who manages all its
 * spaces, as time would: as its maker, recorded as a run of its own (with
 * who asked), in every space it runs in, or one of them (`in`). Its schedule
 * goes on as it was, paused or not. One that events
 * start runs about a document (`about`, one its spaces see that its maker
 * reads), as it is now, where the event would: to try it, or again after a
 * run that didn't go. A routine that runs another calls this, as its own
 * maker, where it is.
 */
import { type Context, defineAction, people, personOf, routinesOf } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { type About, changeOf, type Ref, seenOf, sharedOf } from "../lib/about.ts";
import { start } from "../lib/fire.ts";
import { covers, placeFor, placesOf, spacesFor, spacesInUse } from "../lib/places.ts";
import { type ById, editable, invalid } from "../lib/routines.ts";
import { listOf } from "../../spaces/contract.ts";

export default defineAction({
  description: "Runs a routine now, about a document when it's one that events start",
  allow: people,
  run: async (
    ctx,
    input: ById & {
      about?: Ref;
      // Only here, of the spaces it runs in.
      /** @minLength 1 */
      in?: string;
      // The run of another routine that runs it: the same one, asked again, runs it once.
      /** @minLength 1 */
      after?: string;
    },
  ) => {
    const { routine } = input;
    const found = await editable(ctx, routine);
    if (found.schedule.kind === "event" && !input.about) {
      throw invalid("Something that happens starts this one: say what to run it about (about).");
    }
    const system = ctx.as();
    const about = input.about && await aboutIn(ctx, found, input.about);
    // Pressed by a person, or another routine's work runs it: where that is.
    const chained = routinesOf(ctx.actor).length > 0;
    const by = chained ? undefined : personOf(ctx.actor);
    if (
      input.in !== undefined &&
      !(chained
        ? covers(await listOf(input.in, system), found.in)
        : (await placesOf(found, system)).includes(input.in))
    ) throw invalid("It doesn't run there.");
    const at = input.in ?? about?.at;
    return await start(ctx, found, {
      id: `${routine}@${chained && input.after ? input.after : `now:${crypto.randomUUID()}`}`,
      ...(by ? { by } : {}),
      ...(about ? { about: about.about } : {}),
    }, at === undefined ? await placesOf(found, system) : [at]);
  },
});

/** Where a routine runs for one of its spaces: there, or in the chat that others share with it. */
async function inOne(system: Context, routine: Routine, space: string) {
  const places = await placesOf(routine, system);
  if (places.includes(space)) return space;
  // A chat they share comes first (`placesOf`).
  return (await spacesFor(routine.in, system)).includes(space) ? places[0] : undefined;
}

/** A document, as whoever asks reads it, and where a change to it would run the routine. */
async function aboutIn(
  ctx: Parameters<typeof editable>[0],
  routine: Routine,
  ref: Ref,
): Promise<{ about: About; at: string }> {
  const doc = sharedOf(ctx.resources, ref.collection) &&
    await ctx.db.collection<Record<string, unknown>>(ref.collection).findOne({ _id: ref.id });
  const on = routine.schedule.kind === "event" ? routine.schedule.on : [];
  const type = on.find((type) => changeOf(type)?.collection === ref.collection) ??
    `${ref.collection}.updated`;
  const data = { _id: ref.id, doc };
  const happened = doc && await seenOf(ctx.as(), { type, data });
  const at = happened && await placeFor(routine, happened, () => spacesInUse(ctx.as()));
  if (!doc || !at) throw invalid("That isn't in this routine's space, or it's gone.");
  return { about: { data, doc, ref }, at };
}
