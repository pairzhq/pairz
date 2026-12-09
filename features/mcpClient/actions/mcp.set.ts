/** `mcp.set`: a connection off for some agents, or shared with its space. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { must } from "../../access/spaces/contract.ts";
import { own } from "../lib/own.ts";
import { connections } from "../lib/session.ts";

/** @maxLength 100 */
type AgentName = string;

export default defineAction({
  description: "Switches a connection off for some agents, or shares it with its space",
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
    /** @maxItems 100 */
    off?: AgentName[];
    shared?: boolean;
  }) => {
    const doc = await own(ctx, input.connection);
    if (input.shared) await must(ctx, "manage", doc.in, "Only who manages the space shares there.");
    const { off, shared } = input;
    await connections(ctx).updateOne({ _id: doc._id }, {
      $set: { ...(off ? { off: [...off] } : {}), ...(shared !== undefined ? { shared } : {}) },
    });
    return {};
  },
});
