/**
 * `routine.seen`: where a routine runs, and so who sees it, as `seen.set` has checked it, which
 * calls it (nobody from outside). One someone else has run in more places goes on without what's
 * its maker's alone (their Personal space, their own apps), as when they change what it does, until
 * its maker saves it: they never said it in front of those who'll read it there.
 */
import { defineAction, personOf } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import { allSee } from "../../spaces/contract.ts";

export default defineAction({
  description: "Has a routine run in other spaces (spaces' seen.set calls it)",
  atomic: true,
  run: async (ctx, { id, in: list }: {
    /** @minLength 1 */
    id: string;
    in: string[];
  }) => {
    const routines = ctx.as().db.collection<Routine>("routine");
    const found = await routines.findOne({ _id: id });
    if (!found) return null;
    const who = personOf(ctx.actor);
    const other = who !== undefined && who !== found.by && !allSee(list, found.in);
    await routines.updateOne({ _id: id }, {
      $set: { in: list, ...(other ? { changedBy: who } : {}) },
    });
    return null;
  },
});
