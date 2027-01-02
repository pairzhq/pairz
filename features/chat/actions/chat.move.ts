/**
 * `chat.move`: a conversation goes to another space, with everything in it
 * (its messages, its files, the subthreads agents opened from it, its notes):
 * that space sees it now, and nobody else does. One way to change who sees
 * it: `seen.set`, which says who may (whoever may write in both), and
 * `chat.place`, which takes what's in it along. Moving it is showing it to
 * the space's members, so front ends say first who'll see it and what it drew
 * on (`thread.moving`). Forks stay where they are.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Moves a conversation, with everything in it, to another space",
  allow: inPerson,
  run: async (ctx, input: { thread: string; to: string }) => {
    await ctx.call("seen.set", { on: "thread", id: input.thread, in: [input.to] });
    return { to: input.to };
  },
});
