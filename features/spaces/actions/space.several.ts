/**
 * `space.several`: whether the org has more than one shared space in use. Until it does, what one
 * space sees is what there is, and its pages say nothing of who sees what. Only the feature's own
 * query asks (`space.seeing`), which says so to the org's people.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { PERSONAL } from "../lib/personal.ts";

export default defineAction({
  description: "Whether the org has more than one shared space in use",
  // Only reads: a query asks it. No `allow`: that query's own.
  record: false,
  run: async (ctx, _: Record<string, never>): Promise<boolean> =>
    (await ctx.as().db.collection("space").find(
      { kind: { $ne: PERSONAL }, archived: { $exists: false } },
      { limit: 2 },
    )).length > 1,
});
