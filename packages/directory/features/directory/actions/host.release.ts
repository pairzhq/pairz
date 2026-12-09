/** `host.release` `{ org, host }`: it's no longer the org's (if it was). The system's. */
import { defineAction } from "pairz";
import type { Claiming } from "../lib/hosts.ts";

export default defineAction({
  description: "A host is no longer an org's",
  run: async (ctx, input: Claiming) => {
    const gone = await ctx.db.collection("orgHost").deleteOne({ _id: input.host, org: input.org });
    return { released: gone.deletedCount > 0 };
  },
});
