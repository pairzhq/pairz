/**
 * `mcp.remove`: a server out of the catalog, its client secret with it, and
 * every connection to it (and sign-in under way): by whoever may change it
 * (lib/catalog.ts `mayChange`): a personal one, only its person.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { changeable, servers } from "../lib/catalog.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description: "Removes an MCP server from the catalog, and everyone's connections to it",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    server: string;
  }) => {
    const entry = await changeable(ctx, input.server);
    const gone = await connections(ctx).find({ server: entry._id });
    if (gone.length) {
      await ctx.as().db.collection("mcpFlow").deleteMany({
        connection: { $in: gone.map((c) => c._id) },
      });
    }
    await connections(ctx).deleteMany({ server: entry._id });
    await servers(ctx).deleteOne({ _id: entry._id });
    return {};
  },
});
