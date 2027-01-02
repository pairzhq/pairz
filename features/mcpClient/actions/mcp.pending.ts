/**
 * `mcp.pending`: for the org's owners and admins, what waits for their yes:
 * the spaces' servers asked for (`pending`), and connections from before the
 * catalog (`existing`: they work until approved into it, or removed); each
 * with who'd see it (`in`) and who asked, by name.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { namesFor } from "../../spaces/contract.ts";
import { servers } from "../lib/catalog.ts";
import { runsTheOrg } from "../lib/policy.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description:
    "Lists the spaces' MCP servers, and connections from before the catalog, that wait for the org's yes",
  allow: inPerson,
  run: async (ctx, _: Record<string, never>) => {
    if (!await runsTheOrg(ctx)) {
      throw forbidden("Only the org's owners and admins approve servers.");
    }
    const waiting = await servers(ctx).find({ status: "pending" }, { sort: { asked: 1 } });
    const existing = (await connections(ctx).find({}, { sort: { _id: 1 } })).filter((doc) =>
      !doc.server
    );
    const people = [...new Set([...waiting.map((e) => e.by), ...existing.map((d) => d.person)])];
    const names = await namesFor(ctx, people).catch(() => ({} as Record<string, string>));
    return [
      ...waiting.map((entry) => ({
        server: entry._id,
        status: "pending",
        name: entry.name,
        url: entry.url,
        in: entry.in,
        by: entry.by,
        byName: names[entry.by] ?? entry.by,
        tools: entry.tools,
        asked: entry.asked,
      })),
      ...existing.map((doc) => ({
        connection: doc._id,
        status: "existing",
        name: doc.name,
        url: doc.url,
        in: doc.in,
        by: doc.person,
        byName: names[doc.person] ?? doc.person,
      })),
    ];
  },
});
