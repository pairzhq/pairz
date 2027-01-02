/**
 * `chat.shown`: an interface says an addition went out after an answer (see
 * `Addition`), once per chat per key. Trusted code only, and unrecorded:
 * called from a job, it runs inline and its record goes with the job's next
 * write. Interfaces don't write chat's collections: they say it here.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { now } from "../lib/agents.ts";
import { placeIn } from "../lib/chat-of.ts";

export default defineAction({
  description: "Records that an addition went out after an answer",
  record: false,
  run: async (ctx, input: {
    thread: string;
    /** @pattern ^[\w:.-]{1,120}$ */
    key: string;
    after: string;
    /**
     * @minLength 1
     * @maxLength 40
     */
    medium: string;
    fallback?: boolean;
    /** @maxLength 500 */
    note?: string;
  }) => {
    const thread = await ctx.as().db.collection<Thread>("thread").findOne({ _id: input.thread });
    const place = placeIn(thread);
    ctx.record("shown", {
      _id: `${input.thread}:${input.key}`,
      ...input,
      ...(place ? { in: place } : {}),
      at: now(),
    });
    return { shown: `${input.thread}:${input.key}` };
  },
});
