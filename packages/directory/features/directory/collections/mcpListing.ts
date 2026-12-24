/**
 * Servers of the MCP registry, one document each by its name (`_id`), as the
 * registry last said (lib/listings.ts): those with a web address, to be
 * found, and those it took down (`gone`). `off`: not found any more. Written
 * by the copy alone, and read through `mcpListing.search` and
 * `mcpListing.gone`.
 */
import { defineCollection } from "pairz";

interface McpListingFields {
  name: string;
  title?: string;
  description?: string;
  version?: string;
  url?: string;
  // To search it, in lowercase: its name and title, how long they are, and all its words.
  called?: string;
  /** @integer */
  long?: number;
  find?: string;
  // Not one to find: taken down, or with no address any more.
  off?: boolean;
  // When it was seen taken down.
  gone?: string;
  at: string;
}

export type McpListing = McpListingFields & { _id: string };

export default defineCollection<McpListingFields>({ events: false, indexes: [["gone"]] });
