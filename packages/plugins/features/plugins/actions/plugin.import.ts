/**
 * `plugin.import`: brings a plugin, a skill or an MCP server from outside to
 * a space, by who manages it: a folder of a public repository on GitHub, or
 * a server's name in the MCP registry. It's turned into a plugin like the
 * app's own (lib/outside/), without what can't run here or what it would
 * charge, and waits for a yes (`plugin.approve`), whoever brought it: until
 * then nothing of it is offered or used. Brought again, it's what's there now.
 */
import { defineAction, inPerson } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import { mayChange } from "../lib/offered.ts";
import { byOf } from "../lib/org.ts";
import { addressOf } from "../lib/outside/address.ts";
import { bring } from "../lib/outside/bring.ts";
import { refused } from "../lib/outside/get.ts";

export default defineAction({
  description: "Brings a plugin, a skill or an MCP server from outside to a space, to be approved",
  allow: inPerson,
  run: async (ctx, input: {
    // https://github.com/owner/repository, a folder in it, or a registry's name: com.example/tickets.
    /**
     * @minLength 1
     * @maxLength 1000
     */
    address: string;
    /** @minLength 1 */
    space: string;
    // The folder, and the branch, tag or commit, when the address doesn't say them.
    /** @maxLength 500 */
    path?: string;
    /** @maxLength 200 */
    ref?: string;
  }) => {
    const { space, path, ref } = input;
    if (space === ORG) {
      throw refused("invalid", "A plugin from outside is for one space, not the whole org.");
    }
    await mayChange(ctx, space);
    const found = await ctx.db.collection<{ kind?: string }>("space").findOne({ _id: space });
    const record = await bring(ctx, addressOf(input.address, { path, ref }), {
      space,
      by: byOf(ctx),
      personal: found?.kind === "personal",
    });
    return {
      import: record._id,
      plugin: record.plugin,
      state: record.waiting ? "waiting" : "approved",
    };
  },
});
