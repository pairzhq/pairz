/**
 * Servers of the MCP registry, one document each by its name (`_id`), as the
 * registry last said (lib/listings.ts): those with a web address, to be
 * found, and those it took down (`gone`). `off`: not found any more. Written
 * by the copy alone, and read through `mcpListing.search` and
 * `mcpListing.gone`.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface McpListingFields {
  name: string;
  title?: string;
  description?: string;
  version?: string;
  url?: string;
  // All its words, in lowercase.
  find?: string;
  // Not one to find: taken down, or with no address any more.
  off?: boolean;
  // When it was seen taken down.
  gone?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type McpListing = McpListingFields & { _id: string };

export default defineCollection<McpListingFields>({ events: false, indexes: [["gone"]] });
