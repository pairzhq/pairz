/**
 * `routine.delete`, by its maker or a manager of its space: its timer goes,
 * and it with its runs. The chats it posted in stay, as they are.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { type ById, editable, timerOf } from "../lib/routines.ts";

export default defineAction({
  description: "Deletes a routine; the chats it posted in stay",
  allow: people,
  run: async (ctx, { routine }: ById) => {
    const found = await editable(ctx, routine);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("routine").deleteOne({ _id: routine });
      await tx.db.collection("routineRun").deleteMany({ routine });
      tx.unschedule(timerOf(routine));
    });
    return { deleted: routine, name: found.name };
  },
});
