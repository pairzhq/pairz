/**
 * `card.gone`: what goes with a card that's deleted, or with a workflow: its
 * cards, and every link to or from them, whoever's they are. Only other
 * Actions call it, in the commit of a deletion their caller may make.
 */
import { defineAction } from "pairz";
import type { Card } from "../contract.ts";
import type { CardLink } from "../collections/cardLink.ts";

/** How many cards' links are looked up at once. */
const PAGE = 1_000;

export default defineAction({
  description: "Takes away what goes with a deleted card or workflow",
  as: "workflows",
  atomic: true,
  record: false,
  // No `allow`: only code calls it. Off the record: the deletion it's part of is on it.
  run: async (ctx, { card, workflow }: { card?: string; workflow?: string }) => {
    const rows = ctx.db.collection<CardLink>("cardLink");
    const cards = ctx.db.collection<Card>("card");
    const gone = card
      ? [card]
      : (await cards.find({ workflow: workflow! }, { projection: { _id: 1 } })).map((c) => c._id);
    for (let i = 0; i < gone.length; i += PAGE) {
      const these = { $in: gone.slice(i, i + PAGE) };
      await rows.deleteMany({ from: these }, { writeConcern: { w: 0 } });
      await rows.deleteMany({ to: these }, { writeConcern: { w: 0 } });
    }
    if (workflow) await cards.deleteMany({ workflow }, { writeConcern: { w: 0 } });
  },
});
