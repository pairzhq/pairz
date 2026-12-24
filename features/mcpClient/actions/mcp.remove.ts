/**
 * `mcp.remove`: a server out of the catalog, its client secret with it,
 * every connection to it (and sign-in under way), and what people let agents
 * do with it: by whoever may change it
 * (lib/catalog.ts `mayChange`): a personal one, only its person.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { forget } from "../lib/ask.ts";
import { changeable, servers, signOutAll } from "../lib/catalog.ts";

export default defineAction({
  description: "Removes an MCP server from the catalog, and everyone's connections to it",
  allow: inPerson,
  atomic: true,
  run: async (ctx, input: {
    /** @maxLength 64 */
    server: string;
  }) => {
    const entry = await changeable(ctx, input.server);
    await signOutAll(ctx, entry._id);
    await servers(ctx).deleteOne({ _id: entry._id });
    await forget(ctx, entry._id);
    return {};
  },
});
