/**
 * The catalog: the integrations people installed, each seen by the spaces on
 * its list (`in`: one's Personal space, a space, several, or all), and each
 * one an address and a name, which of its tools may be offered, how it's used
 * (`mode`), and what its tools use that's paid for (`usage`). An entry holds
 * no sign-in: each person connects it with their own account (an
 * `mcpConnection` naming it), a space's manager connects it once for everyone
 * there (`space`), or who installed it turns it on for everyone it's for
 * (`none`, no sign-in); nothing reaches its address until someone does. One
 * that isn't for all spaces may wait (`pending`) for the org's yes (lib/policy.ts). A
 * pre-registered client's secret is a private field, sealed.
 */
import { defineCollection } from "../../../runtime/mod.ts";
import type { Seen } from "../../spaces/contract.ts";
import type {
  McpHeader,
  McpInstallMode,
  McpNotLoaded,
  McpServerStatus,
  McpTool,
  McpUsage,
} from "../contract.ts";

interface ServerFields {
  // Who sees it: spaces, or all of them (`*`).
  in: string[];
  name: string;
  url: string;
  status: McpServerStatus;
  // The tools it may offer, by its server's names: `["*"]`, all of them.
  tools: string[];
  // Who added it, when it was asked for, and the org's yes.
  by: string;
  asked?: string;
  approved?: { by: string; at: string };
  // How it's used: each person's sign-in (the default), the space's one, or none.
  mode?: McpInstallMode;
  // What its tools use that's paid for, and where their answers say how much.
  usage?: McpUsage[];
  // Its sign-in server registers no clients by itself: it needs one (`clientId`) first.
  setup?: boolean;
  // Where a key pasted for it goes: a header of its own, never the key.
  header?: McpHeader;
  // A client registered at its authorization server ahead of time.
  clientId?: string;
  // Open: a client secret is a private field beside these.
  [field: string]: unknown;
}

export default defineCollection<ServerFields>({
  events: false,
  private: ["secret"],
  indexes: [["in", "name"], ["name"], ["status"]],
});

export type Server = {
  _id: string;
  in: Seen;
  name: string;
  url: string;
  status: McpServerStatus;
  tools: string[];
  by: string;
  asked?: string;
  approved?: { by: string; at: string };
  mode?: McpInstallMode;
  usage?: McpUsage[];
  setup?: boolean;
  header?: McpHeader;
  clientId?: string;
  secret?: unknown;
  // With no sign-in (`none`): its tools as listed to anyone, checked when it's
  // approved, edited or checked again; and why it can't be used, if it asks for a sign-in later.
  listed?: McpTool[];
  notLoaded?: McpNotLoaded;
  era?: "modern" | "legacy";
  version?: string;
  checked?: string;
  staleAt?: string;
  problem?: string;
};
