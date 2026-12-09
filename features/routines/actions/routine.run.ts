/**
 * `routine.run`: runs a routine now, by its maker or a manager of its
 * space, as time would: as its maker, recorded as a run of its own (with
 * who asked). Its schedule goes on as it was, paused or not.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import { fire } from "../lib/fire.ts";
import { type ById, editable } from "../lib/routines.ts";

export default defineAction({
  description: "Runs a routine now: its message goes to its agent at once",
  allow: people,
  run: async (ctx, { routine }: ById) => {
    const found = await editable(ctx, routine);
    const by = personOf(ctx.actor);
    return await fire(ctx, found, {
      id: `${routine}@now:${crypto.randomUUID()}`,
      ...(by ? { by } : {}),
    });
  },
});
