/**
 * Notes beside a conversation: for a chat shared with someone outside its
 * space (a contact), a thread of its own in the same space where its people
 * work with agents about it, with all the space reaches, and that the one
 * outside never sees. It's a document apart, not hidden messages in the
 * chat: who sees what stays per document. One per chat (its id is the chat's,
 * `<chat>:notes`), made the first time it's asked for (`chat.notes`), and
 * linked both ways: the notes say what they're about (`about`), and the
 * chat's notes are found by its id.
 */
import type { ReadContext } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { isSubthread } from "./chat-of.ts";

/** The id of a chat's notes: one per chat, so asking twice, or at once, finds the same. */
export const notesOf = (thread: string): string => `${thread}:notes`;

/**
 * Notes about `chat`, as they're first written: in its space, answered by
 * whoever answers the chat (lib/responders.ts), with its title as it is (views call them staff notes around
 * it, in the reader's words: `about` says what they are).
 */
export const notesFor = (chat: Thread, at: string): Thread => ({
  _id: notesOf(chat._id),
  about: chat._id,
  ...(chat.title ? { title: chat.title } : {}),
  ...(chat.in ? { in: chat.in } : {}),
  messages: 0,
  at,
});

type Reads = Pick<ReadContext, "db">;

/** The subthreads hanging from a thread's messages, all the way down: a read for each level. */
export async function subthreadsOf(ctx: Reads, thread: string): Promise<string[]> {
  const all = new Set<string>();
  for (let level = [thread]; level.length;) {
    const found = await ctx.db.collection<Thread>("thread").find(
      { "parent.thread": { $in: level }, fork: true },
      { projection: { parent: 1, fork: 1 } },
    );
    level = found.filter(isSubthread).map((t) => t._id).filter((id) => !all.has(id));
    for (const id of level) all.add(id);
  }
  return [...all].sort();
}

/**
 * A conversation and everything that goes with it: the subthreads hanging
 * from it, and its notes, with theirs. What moves with it, and what's erased
 * with it.
 */
export async function conversationOf(ctx: Reads, thread: string): Promise<string[]> {
  const notes = notesOf(thread);
  const [own, hanging, theirs] = await Promise.all([
    ctx.db.collection<Thread>("thread").findOne({ _id: notes }),
    subthreadsOf(ctx, thread),
    subthreadsOf(ctx, notes),
  ]);
  return [thread, ...(own ? [notes] : []), ...hanging, ...theirs];
}
