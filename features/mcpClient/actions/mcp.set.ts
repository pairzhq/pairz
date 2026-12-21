/** `mcp.set`: switches off some agents or tools on a connection of the caller's own. */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { own } from "../lib/own.ts";
import { connections } from "../lib/session.ts";

/** @maxLength 100 */
type AgentName = string;
/** @maxLength 500 */
type ToolName = string;

export default defineAction({
  description: "Switches a connection off for some agents, or switches some of its tools off",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
    /** @maxItems 100 */
    off?: AgentName[];
    // Its tools switched off, by what its server calls them: neither offered nor called.
    /** @maxItems 500 */
    toolsOff?: ToolName[];
    shared?: boolean;
  }) => {
    const doc = await own(ctx, input.connection);
    if (input.shared) throw forbidden("A connection is only for its owner.");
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
