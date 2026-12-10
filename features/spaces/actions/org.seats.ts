/**
 * `org.seats`: how many people count as the org's seats: everyone but its
 * guests. The host's, for billing.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { ORG } from "../lib/reach.ts";

export default defineAction({
  description: "How many people count as the org's seats: everyone but its guests",
  record: false,
  run: async (ctx, _: Record<string, never>) =>
    (await ctx.as().db.collection<{ role: string }>("member").find({ space: ORG }))
      .filter((m) => m.role !== "guest").length,
});
