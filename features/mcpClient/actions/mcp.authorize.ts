/** `mcp.authorize`: sign in to a connection's server again, or for more access. Unrecorded. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { McpConnected } from "../contract.ts";
import { ready } from "../lib/own.ts";
import { begin } from "../lib/signin.ts";

export default defineAction({
  description: "Starts signing in to a connection's server again, or for more access",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
  }): Promise<McpConnected> => begin(ctx, await ready(ctx, input.connection)),
});
