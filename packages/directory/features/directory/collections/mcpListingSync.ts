/**
 * Where the copy of the MCP registry's list is (lib/listings.ts): one
 * document, `registry`: when it began, where the next page is while there's
 * one, since when what changed is asked for until all of it is read, and
 * whether it was ever whole.
 */
import { defineCollection } from "pairz";

interface SyncFields {
  began: string;
  whole: boolean;
  cursor?: string;
  since?: string;
  // How many times in a row it couldn't be read.
  /** @integer */
  failed?: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type McpListingSync = SyncFields & { _id: string };

export default defineCollection<SyncFields>({ events: false });
