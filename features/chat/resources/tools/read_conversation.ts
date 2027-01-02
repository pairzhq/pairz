/**
 * `read_conversation`, for agents: what was said in a conversation, page by
 * page, without agents' private steps (their tools' calls), people by name,
 * never by the ids they signed in with. Read as the agent, for its person,
 * where it works (design/work.md).
 */
import type { Message } from "../../collections/message.ts";
import type { Thread } from "../../collections/thread.ts";
import { tool } from "../../lib/types.ts";
import { elsewhere, gist, kindOf, line, namedIn } from "../../lib/conversations.ts";
import { namesFor } from "../../../spaces/contract.ts";

export default tool({
  code: true,
  title: "Read a conversation",
  annotations: { readOnly: true },
  description: "Read what was said in another conversation (by its id, from " +
    "list_conversations): its messages, oldest first, the latest `limit` of them, or those " +
    "before `before` (a time from a previous read) to go further back. In this space, or " +
    "another you can read.",
  run: async ({ conversation, limit, before }: {
    /** Its id. */
    conversation: string;
    /**
     * How many (default 30).
     * @integer
     * @minimum 1
     * @maximum 100
     */
    limit?: number;
    /** Only messages before this time (ISO). */
    before?: string;
  }, ctx) => {
    const thread = await ctx.db.collection<Thread>("thread").findOne({ _id: conversation });
    if (!thread?.in) return `No conversation "${conversation}" that you can read.`;
    const most = limit ?? 30;
    const found = await ctx.db.collection<Message>("message").find(
      {
        thread: conversation,
        private: { $ne: true },
        ...(before ? { at: { $lt: before } } : {}),
      },
      { sort: { at: -1 }, limit: most + 1 },
    );
    const shown = found.slice(0, most).reverse();
    if (!shown.length) return before ? "Nothing before that." : "Nothing said there yet.";
    const more = found.length > most
      ? `\n(earlier messages: read again with before: "${shown[0].at}")`
      : "";
    const title = `${thread.title ? ` “${gist(thread.title, 80)}”` : ""}${kindOf(thread)}`;
    const names = await namesFor(ctx, namedIn(shown));
    return `Conversation ${conversation}${title}${elsewhere(thread, ctx.in)}:\n${
      shown.map((m) => line(m, names)).join("\n")
    }${more}`;
  },
});
