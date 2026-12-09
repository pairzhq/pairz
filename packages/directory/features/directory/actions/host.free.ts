/** `host.free` `{ org, host }`: whether the org may claim it (nobody's, or its own already). The system's. */
import { defineAction } from "pairz";
import type { OrgHost } from "../collections/orgHost.ts";
import type { Claiming } from "../lib/hosts.ts";

export default defineAction({
  description: "Whether an org may claim a host: nobody's, or its own already",
  run: async (ctx, input: Claiming) => {
    const had = await ctx.db.collection<OrgHost>("orgHost").findOne({ _id: input.host });
    return { free: !had || had.org === input.org };
  },
});
