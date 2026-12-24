/**
 * `routine.delete`, by its maker or a manager of its space: its timer goes,
 * and it with its runs, and what they wait on someone for. The chats it
 * posted in stay, as they are.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { withdraw } from "../../chat/contract.ts";
import { asked, type ById, editable, timerOf } from "../lib/routines.ts";

export default defineAction({
  description: "Deletes a routine; the chats it posted in stay",
  allow: people,
  atomic: true,
  run: async (ctx, { routine }: ById) => {
    asked(ctx);
    const found = await editable(ctx, routine);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("routine").deleteOne({ _id: routine });
      await tx.db.collection("routineRun").deleteMany({ routine });
      tx.unschedule(timerOf(routine));
    });
    // Its tool's calls that wait for a yes have no run to go on with.
    await withdraw(ctx, {
      "origin.id": routine,
      run: { $exists: true },
      status: "pending",
    });
    return { deleted: routine, name: found.name };
  },
});
