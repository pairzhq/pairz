/**
 * `card.seen`: who sees a card, as `seen.set` has checked its caller may say:
 * the spaces it's for, among those that see its workflow; who sees every card
 * of the workflow still does. Its owner goes with it: someone in no space left
 * on it owns it no more.
 */
import { defineAction } from "pairz";
import type { Seen } from "pairz/features/spaces/contract";
import type { Card } from "../contract.ts";
import { invalid } from "../lib/errors.ts";
import { cardOn, isAmong } from "../lib/load.ts";
import { ownOf, seenBy } from "../lib/whose.ts";

export default defineAction({
  description: "Says whose a card is, and so who sees it",
  // Its caller may take their own space off, and no other: `seen.set` has said so.
  as: "workflows",
  // No `allow`: only code calls it (`seen.set`).
  atomic: true,
  run: async (ctx, { id, in: given }: { id: string; in: Seen }) =>
    await ctx.transaction(async (tx) => {
      const { card, workflow } = await cardOn(tx, id);
      const own = ownOf(given, workflow.in);
      if (!own) throw invalid(`A card is for spaces that see its workflow, “${workflow.name}”.`);
      const list = seenBy(own, workflow.watch);
      const left = !!card.assignee && !await isAmong(ctx, list, card.assignee);
      await tx.db.collection("card").updateOne({ _id: id }, {
        $set: { own, in: list, updated: new Date().toISOString() },
        ...(left ? { $unset: { assignee: "" } } : {}),
      });
      return { in: own, ...(left ? { left: card.assignee } : {}) };
    }),
});
