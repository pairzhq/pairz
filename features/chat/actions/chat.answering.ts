/**
 * `chat.answering`: who answers in a conversation by default. `agents` (as
 * ever): a message that names nobody goes to its agents. `people`: people
 * talk there; a message that names no agent goes to the people it names, else
 * nobody, and agents answer only when @named (or a question one of them
 * asked). A person sets it (not an agent working for one), who may write in
 * its space: the access rules check it, as for renaming it.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";

export default defineAction({
  description: "Sets who answers in a conversation by default: its agents, or people only",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    thread: string;
    by: "agents" | "people";
  }) => {
    const threads = ctx.db.collection<Thread>("thread");
    if (!await threads.findOne({ _id: input.thread })) {
      throw failure("not_found", `No conversation "${input.thread}".`, { public: true });
    }
    const set = await threads.updateOne(
      { _id: input.thread },
      input.by === "people" ? { $set: { peopleOnly: true } } : { $unset: { peopleOnly: "" } },
    );
    if (!set.matchedCount) {
      throw failure("forbidden", "Only someone who may write in its space changes this.", {
        public: true,
      });
    }
    return { thread: input.thread, by: input.by };
  },
});
