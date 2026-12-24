/**
 * `mcp.use`: one call of a connection's tool (`mcp.call` is the app's own
 * MCP server's, so an app can have both). Unrecorded: requests and results
 * can be private and a new use has to recheck authorization, not replay it.
 * What the tool says it used, where its integration declares it
 * (lib/usage.ts), goes with the call that asked (`ctx.use`).
 */
import { defineAction, failure, inPerson, personOf } from "../../../runtime/mod.ts";
import { appsFor } from "../lib/apps.ts";
import { offers, servers } from "../lib/catalog.ts";
import { connections, using, usingAnonymous } from "../lib/session.ts";
import { settingsOf } from "../lib/settings.ts";
import { usageOf } from "../lib/usage.ts";
import { appOf, usable, usableServer } from "../lib/usable.ts";

type Content = { type: string; text?: string };

/** A tool's result as text: its text, else its structured content. */
function textOf(result: { content?: Content[]; structuredContent?: unknown }): string {
  const said = (result.content ?? []).map((c) =>
    c.type === "text" ? c.text ?? "" : `[${c.type} content left out]`
  ).join("\n");
  return said ||
    (result.structuredContent !== undefined ? JSON.stringify(result.structuredContent) : "Done.");
}

export default defineAction({
  description: "Calls a tool of a connected MCP server, or of one nobody signs in to",
  record: false,
  allow: (actor) => !!personOf(actor),
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection?: string;
    // Or an integration nobody signs in to (`none`), by its entry.
    /** @maxLength 64 */
    server?: string;
    /** @maxLength 500 */
    tool: string;
    arguments?: Record<string, unknown>;
  }): Promise<string> => {
    const { settingsOnly, maxResult } = settingsOf(ctx);
    const missing = () => failure("not_found", "No such connection here", { public: true });
    const none = () => failure("not_found", "The server lists no such tool", { public: true });
    if (settingsOnly && !inPerson(ctx.actor!)) throw missing();
    const args = (input.arguments ?? {}) as Record<string, unknown>;
    // One its agent may not use answers as if it weren't there (lib/apps.ts).
    const may = await appsFor(ctx);
    // Whose it is, and where, is lib/usable.ts's: someone else's answers as if it weren't there.
    let result, app;
    if (input.server && !input.connection) {
      const entry = await servers(ctx).findOne({ _id: input.server });
      if (!entry || !may(entry._id) || !await usableServer(ctx, entry)) throw missing();
      const tool = offers(entry, {}, input.tool)
        ? entry.listed?.find((t) => t.name === input.tool)
        : undefined;
      if (!tool) throw none();
      app = entry;
      result = await usingAnonymous(ctx, entry, (session) => session.call(tool, args));
    } else {
      const doc = input.connection
        ? await connections(ctx).findOne({ _id: input.connection })
        : undefined;
      if (!doc || !may(appOf(doc))) throw missing();
      const entry = doc.server ? await servers(ctx).findOne({ _id: doc.server }) : undefined;
      if (!await usable(ctx, doc, entry)) throw missing();
      const tool = offers(entry, doc, input.tool)
        ? doc.tools?.find((t) => t.name === input.tool)
        : undefined;
      if (!tool) throw none();
      app = entry;
      result = await using(ctx, doc, (session) => session.call(tool, args));
    }
    // What it used, by its own numbers, goes on the event of the call that asked for it, however
    // long its words are, or if it failed. Unrated: with no price rule, nothing is charged.
    if (app) { for (const used of usageOf(app, input.tool, result)) ctx.use(used); }
    const text = textOf(result);
    if (new TextEncoder().encode(text).byteLength > maxResult) {
      throw failure("too_large", "The result is too large: ask for less", { public: true });
    }
    if (result.isError) throw failure("mcp_tool", text, { public: true });
    return text;
  },
});
