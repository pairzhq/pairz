/** `cancel_routine`, for agents: one of this space's routines deleted, by its id or name. */
import { tool } from "../../../chat/contract.ts";
import type { Routine } from "../../collections/routine.ts";
import { type In, offer, whereFor } from "../../lib/tools.ts";
import { listedFrom } from "../../../spaces/contract.ts";

export default tool({
  outside: false,
  offer,
  description: "Delete one of this space's routines, by its [id] (from list_routines) or its " +
    "name. Only its maker or who manages every space it runs in may; the chats it posted in stay. In another " +
    "space, give in (its id), or * for those of all spaces.",
  run: async ({ routine, in: there }: {
    /** @minLength 1 */
    routine: string;
    in?: In;
  }, ctx) => {
    const where = await whereFor(ctx, there);
    if ("missing" in where) return where.missing;
    const here = await where.as.db.collection<Routine>("routine").find(
      listedFrom(where.space, ctx),
    );
    const found = here.find((r) => r._id === routine) ??
      here.find((r) => r.name.toLowerCase() === routine.trim().toLowerCase());
    if (!found) return `No routine "${routine}" here.`;
    await where.as.call("routine.delete", { routine: found._id });
    return `Deleted "${found.name}". The chats it posted in stay.`;
  },
});
