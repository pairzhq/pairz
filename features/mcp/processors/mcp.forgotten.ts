/**
 * A contact erased (`contact.deleted`, `contact.forget`), one that came by
 * MCP (`via: "mcp"`): its conversation is closed for good (see lib/closed.ts).
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import { close } from "../lib/closed.ts";

const forgottenProcessor: ProcessorDef = {
  on: "contact.deleted",
  where: { "doc.via": "mcp" },
  key: (event) => String(event.data._id),
  run: async (ctx, event) => void await close(ctx, `contact:${event.data._id}`),
};

export default forgottenProcessor;
