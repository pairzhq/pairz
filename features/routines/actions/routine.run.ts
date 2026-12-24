/**
 * `routine.run`: runs a routine now, by its maker or a manager of its
 * space, as time would: as its maker, recorded as a run of its own (with
 * who asked). Its schedule goes on as it was, paused or not. One that events
 * start runs about a document (`about`, one of its space that its maker
 * reads), as it is now: to try it, or again after a run that didn't go. A
 * routine that runs another calls this, as its own maker.
 */
import { defineAction, people, personOf, routinesOf } from "../../../runtime/mod.ts";
import { type About, type Ref, sharedOf } from "../lib/about.ts";
import { fire } from "../lib/fire.ts";
import { type ById, editable, invalid, keyOf } from "../lib/routines.ts";

export default defineAction({
  description: "Runs a routine now, about a document when it's one that events start",
  allow: people,
  run: async (
    ctx,
    input: ById & {
      about?: Ref;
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
    const about = input.about && await aboutIn(ctx, found.in, input.about);
    // Pressed by a person, or another routine's work runs it.
    const chained = routinesOf(ctx.actor).length > 0;
    const by = chained ? undefined : personOf(ctx.actor);
    return await fire(ctx, found, {
      id: `${routine}@${
        chained && input.after ? input.after : `now:${crypto.randomUUID()}`
      }`,
      ...(by ? { by } : {}),
      ...(about ? { about, key: keyOf(found, about) } : {}),
    });
  },
});

/** A document of the routine's space, as whoever asks reads it. */
async function aboutIn(
  ctx: Parameters<typeof editable>[0],
  space: string,
  ref: Ref,
): Promise<About> {
  const shared = sharedOf(ctx.resources, ref.collection);
  const doc = shared &&
    await ctx.db.collection<Record<string, unknown>>(ref.collection).findOne({ _id: ref.id });
  if (!doc || doc[shared.field ?? "in"] !== space) {
    throw invalid("That isn't in this routine's space, or it's gone.");
  }
  return { data: { _id: ref.id, doc }, doc, ref };
}
