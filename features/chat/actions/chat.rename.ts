/**
 * `chat.rename`: a conversation's new title, a subthread's too, as its people
 * see it in their lists, its header and the palette. Whoever may write in its
 * space gives it, a person or an agent working for one, and the latest
 * stands: the access rules check it, and where others would read what the
 * agent's work drew on, its person says yes first. Its notes (`chat.notes`),
 * titled as it is, take the new title too; asking about them renames the
 * chat. With `channel`, it's one of its space's channels from then on (a chat
 * named where channels show).
 */
import { defineAction, failure, people } from "../../../runtime/mod.ts";
import { mustCover } from "../../spaces/contract.ts";
import type { Thread } from "../collections/thread.ts";
import { gist } from "../lib/conversations.ts";
import { notesOf } from "../lib/notes.ts";
import { LONGEST_TITLE } from "../lib/types.ts";

export default defineAction({
  description: "Renames a conversation",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    thread: string;
    // `LONGEST_TITLE` at most.
    /**
     * @minLength 1
     * @maxLength 120
     */
    title: string;
    // Named as one of its space's channels, too (a front end that shows channels).
    channel?: boolean;
  }) => {
    const title = gist(input.title, LONGEST_TITLE);
    if (!title) throw failure("invalid", "A title says something.", { public: true });
    const asked = await ctx.db.collection<Thread>("thread").findOne({ _id: input.thread });
    if (!asked) throw failure("not_found", `No conversation "${input.thread}".`, { public: true });
    // Notes are titled as their chat: renaming them renames it.
    const thread = asked.about ?? asked._id;
    await mustCover(ctx, `thread:${thread}`, title);
    await ctx.transaction(async (tx) => {
      const threads = tx.db.collection("thread");
      const renamed = await threads.updateOne(
        { _id: thread },
        { $set: { title, ...(input.channel ? { channel: true } : {}) } },
      );
      if (!renamed.matchedCount) {
        throw failure("forbidden", "Only someone who may write in its space renames it.", {
          public: true,
        });
      }
      await threads.updateOne({ _id: notesOf(thread), about: thread }, { $set: { title } });
    });
    return { thread, title };
  },
});
