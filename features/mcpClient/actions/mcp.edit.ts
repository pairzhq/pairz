/**
 * `mcp.edit`: a server's address, or the client its sign-in uses, changed
 * (lib/catalog.ts `change`): by whoever may remove it. A client secret is
 * only ever replaced, never read back: leave it out to keep the saved one.
 * An empty client id drops the client, and its secret. When anything
 * changed, nobody's sign-in to it stands: each connection says to sign in
 * again. Unrecorded: a secret goes through.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { change } from "../lib/catalog.ts";

export default defineAction({
  description: "Changes an MCP server's address or OAuth client; everyone connected signs in again",
  record: false,
  allow: inPerson,
  run: (ctx, input: {
    /** @maxLength 64 */
    server: string;
    /** @maxLength 2000 */
    url?: string;
    // Empty: no client of its own (the app decides).
    /** @maxLength 500 */
    clientId?: string;
    // A new secret; left out, the saved one stays.
    /** @maxLength 2000 */
    clientSecret?: string;
  }) => change(ctx, input.server, input),
});
