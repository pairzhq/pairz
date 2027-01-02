/**
 * `chat.open`: an empty chat in a space, before anything is said in it: a
 * chat to share on its own (a contact's, on a customer line), or one a page
 * opens. With `thread`, that's its id, and opening it again changes nothing
 * (a retry opens the same one). `agents` is its own default responder, who must
 * answer in the space (`not_here` otherwise; `[]`, no agent); without it, the
 * space's.
 * With `channel`, it's named as one of the space's channels (a title, then,
 * is a must); with `starter`, it's the space's starter, its id
 * `starterOf(space)`: made once, whoever opens it first, and kept (never
 * archived nor moved).
 */
import { defineAction, failure, people } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { now, rosterOf } from "../lib/agents.ts";
import { madeAt } from "../lib/chat-of.ts";
import { gist } from "../lib/conversations.ts";
import { mustAnswer } from "../lib/responders.ts";
import { starterOf } from "../lib/threads.ts";
import { LONGEST_TITLE } from "../lib/types.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description: "Opens an empty chat in a space",
  allow: people,
  // Its input's comments are `//`: a doc comment would be a description its schema never had.
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 200
     */
    thread?: string;
    // Where: a space's id, `*`, a channel several spaces see; or the list of who sees it.
    in: Space | Space[];
    /** @maxItems 10 */
    agents?: string[];
    /**
     * @minLength 1
     * @maxLength 120
     */
    title?: string;
    // One of the space's channels: named, listed among them.
    channel?: boolean;
    // The space's starter: with `channel` and a title, its id `starterOf(in)`.
    starter?: boolean;
  }) => {
    const threads = ctx.db.collection<Thread>("thread");
    const title = gist(input.title, LONGEST_TITLE);
    if ((input.channel || input.starter) && !title) {
      throw failure("invalid", "A channel has a name.", { public: true });
    }
    // Where it is, when that's one place: its starter is that one's, as is who answers there.
    const [place, ...others] = [input.in].flat();
    if (others.length && (input.starter || input.agents)) {
      throw failure("invalid", "A space has its starter, and its agents: say one space.", {
        public: true,
      });
    }
    if (input.starter && (input.thread ?? starterOf(place)) !== starterOf(place)) {
      throw failure("invalid", `A space's starter is "${starterOf(place)}".`, { public: true });
    }
    const id = input.starter ? starterOf(place) : input.thread ?? crypto.randomUUID();
    if ((input.thread || input.starter) && await threads.findOne({ _id: id })) {
      return { thread: id };
    }
    if (input.agents) await mustAnswer(ctx, input.agents, await rosterOf(ctx, place));
    const seen = await madeAt(ctx, input.in, title);
    try {
      await threads.insertOne({
        _id: id,
        ...(input.agents ? { agents: input.agents } : {}),
        ...seen,
        ...(title ? { title } : {}),
        ...(input.channel || input.starter ? { channel: true } : {}),
        ...(input.starter ? { starter: true } : {}),
        messages: 0,
        at: now(),
      });
    } catch (error) {
      // Two people opening a space's starter at once: one makes it, the other finds it.
      if ((input.thread || input.starter) && await threads.findOne({ _id: id })) {
        return { thread: id };
      }
      throw error;
    }
    return { thread: id };
  },
});
