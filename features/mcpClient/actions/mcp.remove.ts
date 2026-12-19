/**
 * `mcp.remove`: a server out of the catalog, and every connection to it with
 * it: by the org's owners and admins, whoever added it, or its space's managers.
 */
import { defineAction, failure, forbidden, inPerson, personOf } from "../../../runtime/mod.ts";
import { may } from "../../spaces/contract.ts";
import { servers } from "../lib/catalog.ts";
import { ORG, runsTheOrg } from "../lib/policy.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description: "Removes an MCP server from the catalog, and everyone's connections to it",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    server: string;
  }) => {
    const entry = await servers(ctx).findOne({ _id: input.server });
    if (!entry) throw failure("not_found", "No such server here", { public: true });
    const allowed = await runsTheOrg(ctx) || entry.by === personOf(ctx.actor) ||
      (entry.in !== ORG && await may(ctx, "manage", entry.in));
    if (!allowed) throw forbidden("Only who added it, or manages there, removes it.");
    await connections(ctx).deleteMany({ server: entry._id });
    await servers(ctx).deleteOne({ _id: entry._id });
    return {};
  },
});
