/**
 * `chat.quiet`: a turn that waited for its sender to be quiet (a customer
 * writing several short messages in a row: `chat.send`'s `quiet`) starts
 * now, for the latest of them; the agent reads them all, and answers once.
 * Called by the timer each message set again in its place, as whoever sent
 * it; by nobody else. A message that's gone by then (its chat erased) starts
 * nothing.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Integer } from "../lib/types.ts";

export default defineAction({
  description: "Starts a turn that waited for its chat to be quiet",
  run: async (ctx, turn: { thread: string; agent: string; trigger: string; hops: Integer }) => {
    // Its message, as whoever sent it reads it: gone (its chat erased, they're out of it), no turn.
    if (!await ctx.db.collection("message").findOne({ _id: turn.trigger })) return;
    await ctx.transaction((tx) => {
      // The same id it would have had at once: one turn per message, however often called.
      tx.emit("turn.requested", turn, { id: `${turn.trigger}:${turn.agent}` });
      return Promise.resolve();
    });
  },
});
