/**
 * `mcp.prune`: what's past goes: counters whose window is over, and receipts
 * and openings older than a call cut short is run again for (see
 * collections/). The feature's schedule calls it every ten minutes; nobody
 * outside may.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { RERUN_MS } from "../lib/called.ts";

export default defineAction({
  description: "Drops MCP's counters, receipts and openings that are past",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const now = Date.now();
    const system = ctx.as().db;
    await system.collection("mcp_rate").deleteMany({ until: { $lte: now } });
    await system.collection("mcp_receipt").deleteMany({ at: { $lt: now - RERUN_MS } });
    await system.collection("mcp_opening").deleteMany({ at: { $lt: now - RERUN_MS } });
  },
});
