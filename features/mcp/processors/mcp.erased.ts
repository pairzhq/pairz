/**
 * A chat erased (`thread.deleted`, `chat.erase`), an MCP chat (`mcp-…`): its
 * conversation is closed for good (see lib/closed.ts).
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import { close } from "../lib/closed.ts";

const erasedProcessor: ProcessorDef = {
  on: "thread.deleted",
  key: (event) => String(event.data._id),
  run: async (ctx, event) => {
    const thread = String(event.data._id);
    if (thread.startsWith("mcp-")) await close(ctx, `thread:${thread}`);
  },
};

export default erasedProcessor;
