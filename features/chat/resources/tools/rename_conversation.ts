/**
 * `rename_conversation`: an agent titles the conversation it's in, or another
 * by its id (a subthread, say), as the person it works for could
 * (`chat.rename`). Any agent working for a person has it; one working for a
 * contact doesn't.
 */
import { personOf } from "../../../../runtime/mod.ts";
import { tool } from "../../lib/types.ts";

export default tool({
  title: "Rename a conversation",
  offer: (_agent, _thread, ctx) => !!personOf(ctx.actor),
  description: "Give a conversation or a subthread a new title, which everyone there finds it " +
    "by: this one, or another by its id. Do it when someone asks, when what a subthread is for " +
    "has changed, or, in a conversation a routine started, to say what you found " +
    '("Nov 2 · Competitor cut 8%, we hold"). Otherwise leave the title it has.',
  run: async ({ title, thread }: {
    /**
     * What it's about, in a few plain words.
     * @minLength 1
     * @maxLength 120
     */
    title: string;
    /** Its id; left out, this one. */
    thread?: string;
  }, ctx) => {
    const renamed = await ctx.call<{ title: string }>("chat.rename", {
      thread: thread ?? ctx.thread,
      title,
    });
    return `Titled it "${renamed.title}".`;
  },
});
