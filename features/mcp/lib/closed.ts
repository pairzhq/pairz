/**
 * Erasing an MCP conversation sticks. Its ids come from what names it
 * (ChatGPT's session, a handle), so the same session would otherwise come
 * back to the same contact and chat, made again. Instead, each is closed
 * for good (`mcp_closed`), and the conversation's next call says so: a
 * contact erased (processors/mcp.forgotten.ts), a chat erased
 * (processors/mcp.erased.ts).
 */
import type { Context } from "../../../runtime/mod.ts";

/** Closes a conversation's id for good (`contact:<id>`, `thread:<id>`). */
export const close = (ctx: Context, id: string) =>
  ctx.as().db.collection("mcp_closed").replaceOne(
    { _id: id },
    { at: new Date().toISOString() },
    { upsert: true },
  );
