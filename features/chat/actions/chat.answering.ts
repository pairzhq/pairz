/**
 * `chat.answering`: who answers in a conversation by default (its own default
 * responder): the agents given, who must work in its space (`not_here`
 * otherwise); none (`agents: []`), no agent: people talk there, a message that
 * names no agent goes to the people it names, else nobody, and agents answer
 * only when @named (or a question one of them asked). Without `agents`, it
 * follows what it's in again (lib/responders.ts). A person sets it (not an
 * agent working for one), who may write in its space: the access rules check
 * it, as for renaming it.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { rosterOf } from "../lib/agents.ts";
import { placeIn } from "../lib/chat-of.ts";
import { mustAnswer } from "../lib/responders.ts";

export default defineAction({
  description: "Sets a conversation's default responder: an agent, none, or whoever its space says",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    thread: string;
    // Without it, its space's (or the thread's it hangs from).
    /** @maxItems 10 */
    agents?: string[];
  }) => {
    const threads = ctx.db.collection<Thread>("thread");
    const thread = await threads.findOne({ _id: input.thread });
    if (!thread) {
      throw failure("not_found", `No conversation "${input.thread}".`, { public: true });
    }
    if (input.agents) await mustAnswer(ctx, input.agents, await rosterOf(ctx, placeIn(thread)));
    const set = await threads.updateOne(
      { _id: input.thread },
      input.agents ? { $set: { agents: input.agents } } : { $unset: { agents: "" } },
    );
    if (!set.matchedCount) {
      throw failure("forbidden", "Only someone who may write in its space changes this.", {
        public: true,
      });
    }
    return { thread: input.thread, ...(input.agents ? { agents: input.agents } : {}) };
  },
});
