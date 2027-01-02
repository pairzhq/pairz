/**
 * `org.summary`: how big the org is, its people and spaces: the host's, which
 * reports it to the directory for the platform console.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { ORG } from "../lib/reach.ts";

export default defineAction({
  description: "How big the org is: its people and spaces, for the platform console",
  // No `allow`: the host's, which reports it to the directory.
  run: async (ctx, _: Record<string, never>) => ({
    people: await ctx.db.collection("member").countDocuments({ space: ORG }),
    spaces: await ctx.db.collection("space").countDocuments({ _id: { $ne: ORG } }),
  }),
});
