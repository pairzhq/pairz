/**
 * `plugin.approve`: a yes to a plugin brought from outside, by the org's
 * owners and admins: to the exact copy they read (`digest`), with the tools
 * of its servers that agents may use, each by its name, and any of this app's
 * for its agents. Refused when another copy came meanwhile. From then on the
 * space's managers install it like any other, or update to it. Said again of
 * the approved one, it names other tools. A server's tools nobody named wait.
 */
import { defineAction, inPerson } from "pairz";
import { approve } from "../lib/outside/approve.ts";

/** @maxLength 500 */
type ToolName = string;
interface Named {
  /** @maxLength 64 */
  name: string;
  /** @maxItems 500 */
  tools: ToolName[];
}

export default defineAction({
  description: "Approves a plugin brought from outside, the exact copy that was read",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    import: string;
    // The hash of the copy that was read.
    /**
     * @minLength 1
     * @maxLength 64
     */
    digest: string;
    // The tools each of its servers may offer, by the server's own names. Left out, none, or those
    // approved before for the same address.
    /** @maxItems 20 */
    integrations?: Named[];
    // Tools of this app its agents get besides.
    /** @maxItems 50 */
    agents?: Named[];
  }) => {
    const { integrations, agents } = input;
    const { version } = await approve(ctx, input.import, input.digest, { integrations, agents });
    return { import: input.import, state: "approved", version };
  },
});
