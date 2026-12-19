/**
 * `mcp.policy`: the org's policy for its spaces' servers (lib/policy.ts):
 * read by anyone in the org; set by its owners and admins.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import type { McpSpacesPolicy } from "../contract.ts";
import { policyOf, runsTheOrg, setPolicy } from "../lib/policy.ts";

export default defineAction({
  description: "Reads, or sets, whether the org's spaces may connect MCP servers",
  allow: inPerson,
  run: async (ctx, input: { spaces?: McpSpacesPolicy }) => {
    if (input.spaces) {
      if (!await runsTheOrg(ctx)) throw forbidden("Only the org's owners and admins set it.");
      await setPolicy(ctx, input.spaces);
    }
    return { spaces: await policyOf(ctx) };
  },
});
