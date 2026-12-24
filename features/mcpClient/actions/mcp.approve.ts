/**
 * `mcp.approve`: an org owner or admin answers what waits (`mcp.pending`).
 * A space's server asked for (`server`): yes (with the tools it may offer, if
 * not as asked), and each person may then connect it; no, and it's gone. A
 * connection from before the catalog (`existing`): yes, and its server joins
 * its space's catalog, approved, with it; no, and it's gone. Nothing reaches
 * a server either way.
 */
import { defineAction, failure, forbidden, inPerson } from "../../../runtime/mod.ts";
import { digest } from "../../accounts/contract.ts";
import type { Server } from "../collections/mcpServer.ts";
import { forget } from "../lib/ask.ts";
import { ALL, probeEntry, servers } from "../lib/catalog.ts";
import { runsTheOrg } from "../lib/policy.ts";
import { connections } from "../lib/session.ts";

/** @maxLength 500 */
type ToolName = string;

export default defineAction({
  description:
    "Approves (or refuses) a space's MCP server, or an existing connection, that waits for the org's yes",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    server?: string;
    // Or a connection from before the catalog.
    /** @maxLength 64 */
    connection?: string;
    yes: boolean;
    // The tools it may offer ("*": all).
    /** @maxItems 500 */
    tools?: ToolName[];
  }) => {
    if (!await runsTheOrg(ctx)) {
      throw forbidden("Only the org's owners and admins approve servers.");
    }
    const yes = { by: ctx.actor!.id, at: new Date().toISOString() };
    const tools = input.tools ? [...new Set(input.tools)] : undefined;
    if (input.connection) {
      const doc = await connections(ctx).findOne({ _id: input.connection });
      if (!doc || doc.server) {
        throw failure("not_found", "No existing connection waits by that id", { public: true });
      }
      if (!input.yes) {
        await connections(ctx).deleteOne({ _id: doc._id });
        await forget(ctx, doc._id);
        return { status: "refused" };
      }
      const _id = (await digest(`${doc.in}\n${doc.name}`)).slice(0, 32);
      const before = await servers(ctx).findOne({ _id });
      if (before && before.url !== doc.url) {
        throw failure("invalid", `"${doc.name}" there is another server now: refuse this one`, {
          public: true,
        });
      }
      if (!before) {
        const entry: Server = {
          _id,
          in: doc.in,
          name: doc.name,
          url: doc.url,
          status: "approved",
          tools: tools ?? [ALL],
          by: doc.person,
          approved: yes,
        };
        await servers(ctx).replaceOne({ _id }, entry, { upsert: true });
      }
      await connections(ctx).updateOne({ _id: doc._id }, { $set: { server: _id } });
      return { status: "approved", server: _id };
    }
    const waiting = { _id: input.server ?? "", status: "pending" };
    if (!input.server || !await servers(ctx).findOne(waiting)) {
      throw failure("not_found", "No server waits for approval by that id", { public: true });
    }
    if (!input.yes) {
      await servers(ctx).deleteOne(waiting);
      await forget(ctx, input.server);
      return { status: "refused" };
    }
    await servers(ctx).updateOne(waiting, {
      $set: { status: "approved", approved: yes, ...(tools ? { tools } : {}) },
      $unset: { asked: "" },
    });
    // One nobody signs in to is checked now: asking for a sign-in, it says so, and stays off.
    const approved = await servers(ctx).findOne({ _id: input.server });
    if (approved) {
      await probeEntry(ctx, approved).catch((error) =>
        servers(ctx).updateOne({ _id: input.server }, {
          $set: { problem: (error as Error).message },
        })
      );
    }
    return { status: "approved", server: input.server };
  },
});
