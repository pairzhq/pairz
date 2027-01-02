/**
 * `mcp.set`: a connection of the caller's own off for some agents, some of
 * its tools off (never on beyond what its catalog entry allows), or lent to
 * everyone in those of its spaces they manage, as a service account; never in
 * all spaces.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { ORG } from "../../spaces/contract.ts";
import { servers } from "../lib/catalog.ts";
import { own } from "../lib/own.ts";
import { connections } from "../lib/session.ts";
import { lends } from "../lib/status.ts";

/** @maxLength 100 */
type AgentName = string;
/** @maxLength 500 */
type ToolName = string;

export default defineAction({
  description:
    "Switches a connection off for some agents, switches some of its tools off, or shares it with its space",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
    /** @maxItems 100 */
    off?: AgentName[];
    // Its tools switched off, by what its server calls them: neither offered nor called.
    /** @maxItems 500 */
    toolsOff?: ToolName[];
    // Anyone's in its space, on this sign-in (a service account): its managers only.
    shared?: boolean;
  }) => {
    const doc = await own(ctx, input.connection);
    const entry = doc.server ? await servers(ctx).findOne({ _id: doc.server }) : undefined;
    const lent = input.shared ? await lends(ctx, entry ?? doc) : [];
    if (input.shared && !lent.length) {
      throw forbidden(
        (entry ?? doc).in.includes(ORG)
          ? "Only a space's servers are shared: each person connects their own."
          : "Only who manages the space shares there.",
      );
    }
    const { off, toolsOff, shared } = input;
    await connections(ctx).updateOne({ _id: doc._id }, {
      $set: {
        ...(off ? { off: [...off] } : {}),
        ...(toolsOff ? { toolsOff: [...toolsOff] } : {}),
        ...(shared !== undefined ? { shared } : {}),
        ...(shared ? { in: lent } : {}),
      },
    });
    return {};
  },
});
