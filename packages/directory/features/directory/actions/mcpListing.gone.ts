/**
 * `mcpListing.gone` `{ names }`: which of these servers the MCP registry took
 * down, for an org that has them to be told. The system's: orgs ask through
 * their `directory` resource (`mcpGone`). Unrecorded.
 */
import { defineAction } from "pairz";
import type { McpListing } from "../collections/mcpListing.ts";

/** @maxLength 300 */
type ServerName = string;

export default defineAction({
  description: "Says which of these MCP servers the registry took down",
  record: false,
  run: async (ctx, { names }: {
    /** @maxItems 500 */
    names: ServerName[];
  }) =>
    (await ctx.db.collection<McpListing>("mcpListing").find({
      _id: { $in: names },
      gone: { $exists: true },
    })).map(({ name }) => name),
});
