/**
 * `mcp.callback`: the authorization server sent the person back. Unrecorded:
 * a code and a state go through.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { McpConnected } from "../contract.ts";
import { finish, type Returned } from "../lib/signin.ts";

export default defineAction({
  description: "Finishes signing in to an MCP server, once its authorization server answered",
  record: false,
  allow: inPerson,
  run: (ctx, input: {
    /** @maxLength 500 */
    state?: string;
    /** @maxLength 4096 */
    code?: string;
    /** @maxLength 2000 */
    iss?: string;
    /** @maxLength 200 */
    error?: string;
  }): Promise<McpConnected> => finish(ctx, input as Returned),
});
