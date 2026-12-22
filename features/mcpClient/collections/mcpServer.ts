/**
 * The catalog: org, space and person-scoped entries (a personal entry has
 * `in: SELF` and is visible only to `by`, aside from the approval queue), each
 * one an address and a name, and which of its tools may be offered. An entry
 * holds no sign-in: each person connects it with their own account (an
 * `mcpConnection` naming it), and nothing reaches its address until someone
 * does. A space's entry may wait (`pending`) for the org's yes (lib/policy.ts).
 * A pre-registered client's secret is a private field, sealed.
 */
import { defineCollection } from "../../../runtime/mod.ts";
import type { McpServerStatus } from "../contract.ts";

interface ServerFields {
  in: string;
  name: string;
  url: string;
  status: McpServerStatus;
  // The tools it may offer, by its server's names: `["*"]`, all of them.
  tools: string[];
  // Who added it, when it was asked for, and the org's yes.
  by: string;
  asked?: string;
  approved?: { by: string; at: string };
  // A client registered at its authorization server ahead of time.
  clientId?: string;
  // Open: a client secret is a private field beside these.
  [field: string]: unknown;
}

export default defineCollection<ServerFields>({
  events: false,
  private: ["secret"],
  indexes: [["in"], ["status"]],
});

export type Server = {
  _id: string;
  in: string;
  name: string;
  url: string;
  status: McpServerStatus;
  tools: string[];
  by: string;
  asked?: string;
  approved?: { by: string; at: string };
  clientId?: string;
  secret?: unknown;
};
