/**
 * `plugin.search`: servers of the MCP registry with these words, for someone
 * who could bring one to a space (`plugin.import` takes the name), from the
 * directory's copy of its list. Without one it's refused, and says to give a
 * server's name. Unrecorded.
 */
import { defineAction, inPerson } from "pairz";
import { mayChange } from "../lib/offered.ts";
import { mustBeOn } from "../lib/outside/bring.ts";
import { refused } from "../lib/outside/get.ts";
import { find } from "../lib/outside/registry.ts";

export default defineAction({
  description: "Finds MCP servers in the registry, to bring one to a space",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 200 */
    words: string;
    /** @minLength 1 */
    space: string;
  }) => {
    mustBeOn(ctx);
    await mayChange(ctx, [input.space]);
    const words = input.words.trim();
    if (words.length < 3) throw refused("invalid", "Type three letters or more.");
    return { servers: await find(ctx, words) };
  },
});
