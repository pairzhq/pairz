/**
 * A person's connection to an MCP server, with their own sign-in: whose it
 * is, where it works (a space, a personal server `SELF`, or the org `ORG`), its server
 * and its catalog entry (`server`; none for one from before the catalog), how
 * it stands, and its tools as the server last listed them. Its tokens (and a
 * client secret, when it has one) are private fields, sealed with the feature's
 * key. Its changes record no events (a lifecycle event copies the document).
 */
import { defineCollection, type Json } from "../../../runtime/mod.ts";
import type {
  McpHeader,
  McpNotLoaded,
  McpReconnectReason,
  McpStatus,
  McpTool,
} from "../contract.ts";

// Its document as the schema says it; `Connection` below is how code reads one.
interface ConnectionFields {
  person: string;
  in: string;
  name: string;
  url: string;
  status: McpStatus;
  // Shared with its space by its manager: anyone's there (a service account).
  shared?: boolean;
  off?: string[];
  // Its catalog entry.
  server?: string;
  // Its tools its person switched off, beyond what the entry allows.
  toolsOff?: string[];
  tools?: Json[];
  // Tools the server listed that weren't loaded: past the limit, or unusable.
  notLoaded?: { limit: number; unusable: number };
  era?: "modern" | "legacy";
  version?: string;
  checked?: string;
  staleAt?: string;
  problem?: string;
  // Why it needs reconnecting, when it does.
  reason?: McpReconnectReason;
  // Sign-in: what it was granted, where, and as which client.
  issuer?: string;
  resource?: string;
  tokenEndpoint?: string;
  clientId?: string;
  registration?: string;
  // Where its pasted key goes, when that isn't the usual header.
  header?: McpHeader;
  scopes?: string[];
  wanted?: string[];
  expires?: string;
  refreshed?: string;
  /** @integer */
  rev?: number;
  // Open: its tokens, and a client secret, are private fields beside these.
  [field: string]: unknown;
}

export default defineCollection<ConnectionFields>({
  events: false,
  private: ["tokens", "secret"],
  indexes: [["in"], ["person"], ["server"]],
});

export type Connection = {
  _id: string;
  person: string;
  in: string;
  name: string;
  url: string;
  status: McpStatus;
  // Shared with its space by its manager: anyone's there (a service account).
  shared?: boolean;
  off?: string[];
  server?: string;
  toolsOff?: string[];
  tools?: McpTool[];
  notLoaded?: McpNotLoaded;
  era?: "modern" | "legacy";
  version?: string;
  checked?: string;
  staleAt?: string;
  problem?: string;
  // Why it needs reconnecting, when it does.
  reason?: McpReconnectReason;
  issuer?: string;
  resource?: string;
  tokenEndpoint?: string;
  clientId?: string;
  registration?: string;
  header?: McpHeader;
  scopes?: string[];
  wanted?: string[];
  expires?: string;
  refreshed?: string;
  rev?: number;
  tokens?: unknown;
  secret?: unknown;
};
