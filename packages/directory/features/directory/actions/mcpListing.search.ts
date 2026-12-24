/**
 * `mcpListing.search` `{ words }`: the MCP registry's servers with every one
 * of these words, 30 at most, from the directory's copy. The system's: orgs
 * ask through their `directory` resource (`mcpServers`). Unrecorded.
 */
import { defineAction } from "pairz";
import { search } from "../lib/listings.ts";

export default defineAction({
  description: "Finds MCP servers by their words, in the copy of the registry's list",
  record: false,
  run: async (ctx, { words }: {
    /** @maxLength 200 */
    words: string;
  }) =>
    (await search(ctx, words)).map(({ name, title, description, version = "", url = "" }) => ({
      name,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      version,
      url,
    })),
});
