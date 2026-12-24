/**
 * `mcp.servers`: the catalog as the caller sees it: the org's (not for its
 * guests) and their spaces', each with whether it waits, how it's used
 * (`mode`), and whether they connected it.
 */
import { defineAction, inPerson, personOf } from "../../../runtime/mod.ts";
import { modeOf, servers, visible } from "../lib/catalog.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description: "Lists the MCP servers in the catalog the person may connect, and which they did",
  record: false,
  allow: inPerson,
  atomic: true,
  run: async (ctx, _: Record<string, never>) => {
    const mine = await connections(ctx).find({ person: personOf(ctx.actor)! });
    const connected = new Set(mine.map((doc) => doc.server));
    const seen = [];
    for (const entry of await servers(ctx).find({}, { sort: { name: 1 } })) {
      if (!await visible(ctx, entry)) continue;
      seen.push({
        server: entry._id,
        name: entry.name,
        url: entry.url,
        space: entry.in,
        status: entry.status,
        mode: modeOf(entry),
        tools: entry.tools,
        connected: connected.has(entry._id),
      });
    }
    return seen;
  },
});
