/**
 * Every shared space starts with its starter (the server's `chat` settings'
 * `starter`, `"general"` with channels): made as the space is, by `chat.open`
 * as a page opening it would, so a new space lists it at once. On the app's
 * own authority (`as`), from when it starts: a space made before still gets
 * it the first time its page opens it. Once per space, however often it runs.
 */
import { defineProcessor, type Event } from "../../../runtime/mod.ts";
import { settingsOf } from "../lib/types.ts";

export default defineProcessor({
  on: "space.created",
  key: (event: Event) => String(event.data._id),
  as: "chat-starter",
  start: "now",
  run: async (ctx, event) => {
    const title = settingsOf(ctx).starter;
    const { kind } = event.data.doc as { kind?: string };
    if (!title || kind !== "shared") return;
    const space = String(event.data._id);
    await ctx.call("chat.open", { in: space, title, channel: true, starter: true });
  },
});
