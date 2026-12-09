/**
 * A connection to an MCP server: whose it is, where it works, its server, how
 * it stands, and its tools as the server last listed them. Its tokens (and a
 * client secret, when it has one) are private fields, sealed with the feature's
 * key. Its changes record no events (a lifecycle event copies the document).
 */
import { defineCollection } from "../../../runtime/mod.ts";
import type { McpStatus, McpTool } from "../contract.ts";

const connectionSchema = {
  type: "object",
  properties: {
    person: { type: "string" },
    in: { type: "string" },
    name: { type: "string" },
    url: { type: "string" },
    status: { enum: ["signing_in", "connected", "needs_reconnect"] },
    shared: { type: "boolean" },
    off: { type: "array", items: { type: "string" } },
    tools: { type: "array" },
    era: { enum: ["modern", "legacy"] },
    version: { type: "string" },
    checked: { type: "string" },
    staleAt: { type: "string" },
    problem: { type: "string" },
    // Sign-in: what it was granted, where, and as which client.
    issuer: { type: "string" },
    resource: { type: "string" },
    tokenEndpoint: { type: "string" },
    clientId: { type: "string" },
    registration: { type: "string" },
    scopes: { type: "array", items: { type: "string" } },
    wanted: { type: "array", items: { type: "string" } },
    expires: { type: "string" },
    refreshed: { type: "string" },
    rev: { type: "integer" },
  },
  required: ["person", "in", "name", "url", "status"],
} as const;

// Its schema by hand: `status` and `era` are bare enums (a type would add `type: "string"`), and
// `era` is optional, which a type can't say with the bare enum inside.
export default defineCollection({
  schema: connectionSchema,
  events: false,
  private: ["tokens", "secret"],
  indexes: [["in"], ["person"]],
});

export type Connection = {
  _id: string;
  person: string;
  in: string;
  name: string;
  url: string;
  status: McpStatus;
  shared?: boolean;
  off?: string[];
  tools?: McpTool[];
  era?: "modern" | "legacy";
  version?: string;
  checked?: string;
  staleAt?: string;
  problem?: string;
  issuer?: string;
  resource?: string;
  tokenEndpoint?: string;
  clientId?: string;
  registration?: string;
  scopes?: string[];
  wanted?: string[];
  expires?: string;
  refreshed?: string;
  rev?: number;
  tokens?: unknown;
  secret?: unknown;
};
