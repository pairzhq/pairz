/**
 * `chat.erase`: a chat, gone with everything chat keeps of it (its messages,
 * files, mentions, waits, what's being written, the steps in flight, turns waiting for
 * a quiet moment, the subthreads hanging from it, and its notes), for erasing someone's personal
 * data (LGPD, GDPR). Other features erase what they keep of it on `thread.deleted` (the
 * history feature, its summaries). Ledgers (records: what was `shown` after
 * its answers, what went out to WhatsApp) can't be changed, and the event
 * log keeps what happened: both stay until retention removes them. Trusted
 * code only: it calls this once it decided whose data goes (`contact.forget`).
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { quietId } from "../lib/delivery.ts";
import { conversationOf } from "../lib/notes.ts";

export default defineAction({
  description: "Erases a chat and everything in it",
  run: async (ctx, input: { thread: string }) => {
    const messages = ctx.db.collection<Message>("message");
    // The chat, the subthreads hanging from it all the way down, and its notes: about them too.
    const all = await conversationOf(ctx, input.thread);
    // The quiet windows of what was sent there (`chat.send`'s `quiet`) end too.
    const waits = await messages.find({ thread: { $in: all }, quiet: { $exists: true } });
    const windows = new Set(waits.flatMap((m) => m.to.map((to) => quietId(m.thread, m.from, to))));
    await ctx.transaction(async (tx) => {
      for (const window of windows) tx.unschedule(window);
      for (const collection of ["message", "file", "live", "mention"]) {
        await tx.db.collection(collection).deleteMany({ thread: { $in: all } });
      }
      await tx.db.collection("thread").deleteMany({ _id: { $in: all } });
    });
    return { erased: all.length };
  },
});
