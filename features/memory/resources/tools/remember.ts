/** `remember`: offered to the agents with memory, where they have it. */
import { tool } from "../../../chat/contract.ts";
import type { Message } from "../../../chat/contract.ts";
import { aboutOf, scopeFor } from "../../lib/scope.ts";
import { keep } from "../../lib/search.ts";
import { applies } from "../../lib/settings.ts";

export default tool({
  code: true,
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  offer: (agent, _thread, ctx) => applies(ctx, agent),
  description:
    "Remember something worth knowing in later conversations: one self-contained statement " +
    "naming who it is about, and why it matters if that isn't obvious. about: the person it " +
    'concerns, by name (by default, the person you\'re talking with), "me" for a note to ' +
    'yourself, "thread" for this conversation only, or "everyone". core: true for what you ' +
    "should always have in mind about them (who they are, strong preferences). Remembering " +
    "something you already know updates it; give the id to correct a specific memory.",
  run: async (input: {
    /** @minLength 1 */
    text: string;
    about?: string;
    core?: boolean;
    /** A memory to update, as [id]. */
    id?: string;
  }, ctx) => {
    const [scope, trigger] = await Promise.all([
      scopeFor(ctx),
      ctx.db.collection<Message>("message").findOne({ _id: ctx.trigger }),
    ]);
    return await keep(ctx, {
      ...(scope.in ? { in: scope.in } : {}),
      text: input.text,
      about: aboutOf(input.about, scope, ctx, trigger),
      ...(input.core !== undefined ? { core: input.core } : {}),
      by: ctx.agent,
      source: { thread: ctx.thread, message: ctx.trigger },
    }, input.id);
  },
});
