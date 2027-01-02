/**
 * `card.linked`: the rows of what some cards point to, and of the latest that
 * point to one, as they are. Only the feature's own query (`card.links`) and
 * Actions call it: what of it someone may see is theirs to sort out.
 */
import { defineAction } from "pairz";
import type { CardLink } from "../collections/cardLink.ts";

export default defineAction({
  description: "Reads what cards point to, and what points to one",
  as: "workflows",
  atomic: true,
  record: false,
  // No `allow`: only code calls it.
  run: async (ctx, { cards, latest }: {
    cards: string[];
    // How many of those that point to the first; none, unless given.
    latest?: number;
  }) => {
    const rows = ctx.db.collection<CardLink>("cardLink");
    return {
      to: await rows.find({ from: cards.length > 1 ? { $in: cards } : cards[0] }, {
        sort: { field: 1, n: 1 },
      }),
      from: latest ? await rows.find({ to: cards[0] }, { sort: { at: -1 }, limit: latest }) : [],
    };
  },
});
