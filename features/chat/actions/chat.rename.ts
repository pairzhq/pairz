/**
 * `chat.rename`: a conversation's new title, as its people see it in their
 * lists, its header and the palette. A person names it (not an agent working
 * for one), who may write in its space: the access rules check it. Its notes
 * (`chat.notes`), titled as it is, take the new title too; asking about them
 * renames the chat. A name someone gave stays: an agent that may name a chat
 * it started (a routine's run, `renamable`) no longer does. With `channel`,
 * it's one of its space's channels from then on (a chat named where
 * channels show).
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { notesOf } from "../lib/notes.ts";

export default defineAction({
  description: "Renames a conversation",
  allow: inPerson,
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
    const title = input.title.replace(/\s+/g, " ").trim();
    if (!title) throw failure("invalid", "A title says something.", { public: true });
    const asked = await ctx.db.collection<Thread>("thread").findOne({ _id: input.thread });
    if (!asked) throw failure("not_found", `No conversation "${input.thread}".`, { public: true });
    // Notes are titled as their chat: renaming them renames it.
    const thread = asked.about ?? asked._id;
    await ctx.transaction(async (tx) => {
      const threads = tx.db.collection("thread");
      const renamed = await threads.updateOne(
        { _id: thread },
        { $set: { title, ...(input.channel ? { channel: true } : {}) }, $unset: { renamable: "" } },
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
