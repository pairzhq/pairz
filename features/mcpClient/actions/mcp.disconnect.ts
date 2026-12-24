/** `mcp.disconnect`: a connection goes, and its tokens with it. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { forget } from "../lib/ask.ts";
import { own } from "../lib/own.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description: "Removes a connection and its tokens",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
  }) => {
    const doc = await own(ctx, input.connection);
    await connections(ctx).deleteOne({ _id: doc._id });
    // One from before the catalog is its own integration: what was let of it goes too.
    if (!doc.server) await forget(ctx, doc._id);
    return {};
  },
});
