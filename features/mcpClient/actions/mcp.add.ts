/**
 * `mcp.add`: a server into the catalog (lib/catalog.ts), with the tools it
 * may offer, and a client registered for it ahead of time, if it needs one:
 * the org's (`space: "*"`) by its owners and admins; a space's under the
 * org's policy. It holds no sign-in, and nothing reaches it: each person
 * connects it with their own account (`mcp.connect`).
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { add } from "../lib/catalog.ts";

/** @maxLength 500 */
type ToolName = string;

export default defineAction({
  description: "Adds an MCP server to the org's catalog, or a space's, for each person to connect",
  allow: inPerson,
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
    /** @maxLength 500 */
    clientId?: string;
    /** @maxLength 2000 */
    clientSecret?: string;
  }) => {
    const entry = await add(ctx, input);
    return { server: entry._id, status: entry.status };
  },
});
