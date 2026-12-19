/**
 * `mcp.use`: one call of a connection's tool (`mcp.call` is the app's own
 * MCP server's, so an app can have both). Recorded, so a retried turn that
 * already made it gets the result back instead of calling twice. Only whom
 * the connection is for may: its person (or an agent working for them),
 * anyone in the space once shared; an agent only where it's connected, and
 * not one it's off for (lib/usable.ts). A tool its catalog entry doesn't
 * allow, or its person switched off, is no tool.
 */
import { defineAction, failure, personOf } from "../../../runtime/mod.ts";
import { offers, servers } from "../lib/catalog.ts";
import { connections, using } from "../lib/session.ts";
import { settingsOf } from "../lib/settings.ts";
import { usable } from "../lib/usable.ts";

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
  description: "Calls a tool of a connected MCP server",
  allow: (actor) => !!personOf(actor),
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
    /** @maxLength 500 */
    tool: string;
    arguments?: Record<string, unknown>;
  }): Promise<string> => {
    const doc = await connections(ctx).findOne({ _id: input.connection });
    const entry = doc?.server ? await servers(ctx).findOne({ _id: doc.server }) : undefined;
    if (!doc || !await usable(ctx, doc, entry)) {
      throw failure("not_found", "No such connection here", { public: true });
    }
    const tool = offers(entry, doc, input.tool)
      ? doc.tools?.find((t) => t.name === input.tool)
      : undefined;
    if (!tool) throw failure("not_found", "The server lists no such tool", { public: true });
    const result = await using(
      ctx,
      doc,
      (session) => session.call(tool, (input.arguments ?? {}) as Record<string, unknown>),
    );
    const text = textOf(result);
    const { maxResult } = settingsOf(ctx);
    if (new TextEncoder().encode(text).byteLength > maxResult) {
      throw failure("too_large", "The result is too large: ask for less", { public: true });
    }
    if (result.isError) throw failure("mcp_tool", text, { public: true });
    return text;
  },
});
