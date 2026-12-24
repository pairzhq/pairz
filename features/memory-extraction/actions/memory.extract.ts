/**
 * `memory.extract`: a conversation quiet since its latest messages, what
 * they said is read now. Called by the timer each message set again in its
 * place, as whoever sent it; by nobody else. While the org can't spend, it's
 * tried again later (`held`).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { extract, type Progress } from "../lib/extract.ts";

export default defineAction({
  description: "Reads what a quiet conversation said since its last extraction",
  run: async (ctx, { thread }: { thread: string }) => {
    const state = await ctx.db.collection<Progress>("memoryProgress").findOne({ _id: thread });
    if (state?.pending.length) await extract(ctx, thread, state.pending, state.held);
  },
});
