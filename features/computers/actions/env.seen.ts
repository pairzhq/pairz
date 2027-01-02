/**
 * `env.seen`: which spaces have a variable, as `seen.set` has checked it, which calls it (nobody
 * from outside). Refused where a space would have its name twice. Apps of the spaces that have it
 * now, or no longer do, start again with what they're given.
 */
import { defineAction, invalid } from "../../../runtime/mod.ts";
import type { EnvVar } from "../collections/envVar.ts";
import { appsEnvOf } from "../lib/app-env.ts";
import { envList, mustBeFree } from "../lib/env.ts";

export default defineAction({
  description: "Gives a variable to other spaces (spaces' seen.set calls it)",
  run: async (ctx, { id, in: given }: {
    /** @minLength 1 */
    id: string;
    in: string[];
  }) => {
    const list = await envList(ctx, given);
    const before = await ctx.as().transaction(async (tx) => {
      const vars = tx.db.collection<EnvVar>("envVar");
      const found = await vars.findOne({ _id: id });
      if (!found) return undefined;
      if (found.app) throw invalid("An app's own variable stays with it.");
      await mustBeFree(tx, { ...found, in: list });
      await vars.updateOne({ _id: id }, { $set: { in: list } });
      return found.in;
    });
    if (before) await appsEnvOf(ctx, before, list);
    return null;
  },
});
