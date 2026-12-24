/**
 * `mcp.add`: an integration installed, a server into the catalog
 * (lib/catalog.ts), with the tools it may offer, how it's used (`mode`), and a
 * client registered for it ahead of time, if it needs one (its setup): the
 * org's (`space: "*"`) by its owners and admins; a space's by its managers,
 * under the org's policy. It holds no sign-in, and nothing reaches it until
 * someone connects it (`mcp.connect`): each person with their own account, a
 * manager once for the space (`space`), or who installed it, turning it on
 * for everyone (`none`).
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { McpHeader, McpInstallMode, McpUsage } from "../contract.ts";
import { add } from "../lib/catalog.ts";

/** @maxLength 500 */
type ToolName = string;

export default defineAction({
  description:
    "Installs an integration (an MCP server) for the org, a space or yourself, and how it's used",
  allow: inPerson,
  // The client secret is sealed by the server: never written to the record as given.
  private: ["clientSecret"],
  atomic: true,
  run: async (ctx, input: {
    /** @maxLength 2000 */
    url: string;
    /** @pattern ^[a-z][a-z0-9-]{0,23}$ */
    name: string;
    // A space's id, or "*": the org's.
    /** @maxLength 200 */
    space: string;
    // The tools it may offer, by its server's names; ["*"]: all, those it adds later too.
    /** @maxItems 500 */
    tools: ToolName[];
    // What its tools use that's paid for, and where their answers say how much.
    /** @maxItems 50 */
    usage?: McpUsage[];
    // How it's used: each person signs in (the default), one account for the space, or none.
    mode?: McpInstallMode;
    // Where the key each person pastes goes, when that isn't `Authorization: Bearer`; null, there
    // from now on. Unsaid, it stays where it went.
    header?: McpHeader | null;
    // In a transaction, which can't wait for its address: it's asked once that commits
    // (`mcp.refresh`), for one nobody signs in to.
    later?: true;
    /** @maxLength 500 */
    clientId?: string;
    /** @maxLength 2000 */
    clientSecret?: string;
  }) => {
    const entry = await add(ctx, input);
    return { server: entry._id, status: entry.status };
  },
});
