/** `mcp.authorize`: sign in to a connection's server again, or for more access. Unrecorded. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { McpConnected } from "../contract.ts";
import { servers } from "../lib/catalog.ts";
import { ready } from "../lib/own.ts";
import { clientSecretOf } from "../lib/session.ts";
import { begin } from "../lib/signin.ts";

export default defineAction({
  description: "Starts signing in to a connection's server again, or for more access",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
  }): Promise<McpConnected> => {
    const doc = await ready(ctx, input.connection);
    // The client its server was added with (a person's own, for an app that
    // registers none, like Google's): signing in again uses it too.
    const entry = doc.server ? await servers(ctx).findOne({ _id: doc.server }) : undefined;
    return begin(
      ctx,
      doc,
      entry?.clientId
        ? {
          clientId: entry.clientId,
          clientSecret: await clientSecretOf(ctx, entry._id, entry.secret),
        }
        : {},
    );
  },
});
