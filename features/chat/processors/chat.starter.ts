/**
 * Every shared space starts with its starter (the server's `chat` settings'
 * `starter`, `"general"` with channels): made as the space is, by `chat.open`
 * as a page opening it would, so a new space lists it at once. On the app's
 * own authority (`as`), from when it starts: a space made before still gets
 * it the first time its page opens it. Once per space, however often it runs.
 *
 * Until someone writes in it, it's a new chat like any other: when another
 * agent comes to answer the space's (`space.agent`: its people chose one, or
 * it was started with a plugin), the starter is with that one.
 */
import { defineProcessor, type Event } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { starterOf } from "../lib/threads.ts";
import { settingsOf } from "../lib/types.ts";

export default defineProcessor({
  on: ["space.created", "space.updated"],
  where: { $or: [{ changed: { $exists: false } }, { changed: "agent" }, { removed: "agent" }] },
  key: (event: Event) => String(event.data._id),
  as: "chat-starter",
  start: "now",
  run: async (ctx, event) => {
    const title = settingsOf(ctx).starter;
    if (!title) return;
    const space = String(event.data._id);
    const { kind, agent } = event.data.doc as { kind?: string; agent?: string };
    if (event.type === "space.updated") {
      await ctx.db.collection<Thread>("thread").updateOne(
        { _id: starterOf(space), messages: 0 },
        { $set: { agents: agent ? [agent] : [] } },
      );
    } else if (kind === "shared") {
      await ctx.call("chat.open", { in: space, title, channel: true, starter: true });
    }
  },
});
