/**
 * `mcp.set`: a connection of the caller's own off for some agents, some of
 * its tools off (never on beyond what its catalog entry allows), or shared
 * with its space as a service account (its managers only; never the org's
 * servers, nor a personal one).
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { must } from "../../spaces/contract.ts";
import { own } from "../lib/own.ts";
import { ORG, SELF } from "../lib/policy.ts";
import { connections } from "../lib/session.ts";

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
    if (input.shared) {
      if (doc.in === ORG || doc.in === SELF) {
        throw forbidden("Only a space's servers are shared: each person connects their own.");
      }
      await must(ctx, "manage", doc.in, "Only who manages the space shares there.");
    }
    const { off, toolsOff, shared } = input;
    await connections(ctx).updateOne({ _id: doc._id }, {
      $set: {
        ...(off ? { off: [...off] } : {}),
        ...(toolsOff ? { toolsOff: [...toolsOff] } : {}),
        ...(shared !== undefined ? { shared } : {}),
      },
    });
    return {};
  },
});
