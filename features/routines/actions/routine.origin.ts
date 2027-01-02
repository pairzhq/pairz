/**
 * `routine.origin`: a routine as what sets work going (chat's `Origin`), with
 * who it runs as and where (the spaces on its list), for what scopes a yes to it (computers). Feature code
 * calls it, through the `origins` resource: nobody from outside.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { originFor } from "../lib/fire.ts";

export default defineAction({
  description: "A routine, as what sets work going",
  run: async (ctx, { id }: {
    /** @minLength 1 */
    id: string;
  }) => {
    const found = await ctx.as().db.collection<Routine>("routine").findOne({ _id: id });
    return found
      ? {
        origin: originFor(found),
        by: found.by,
        in: found.in,
      }
      : null;
  },
});
