/**
 * `mcpListing.refresh`: goes on with the copy of the MCP registry's list, or
 * asks for what changed in the last hour (lib/listings.ts), where the app
 * keeps one (`directory.mcpRegistry`). By its schedule.
 */
import { defineAction } from "pairz";
import { refresh } from "../lib/listings.ts";

export default defineAction({
  description: "Brings the copy of the MCP registry's list up to date",
  record: false,
  // No `allow`: only the system calls it.
  run: (ctx, _: Record<string, never>) => refresh(ctx),
});
