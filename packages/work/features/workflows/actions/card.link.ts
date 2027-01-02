/**
 * `card.link`: what a card's card fields point to now, each the whole list, in
 * order: cards by their ids, or links it had already by theirs. Only other
 * Actions call it, once they've checked as their caller which of those cards
 * they see (`seen`): the rows name both cards, so only the workflows feature reads them.
 */
import { defineAction } from "pairz";
import type { CardLink } from "../collections/cardLink.ts";
import { invalid } from "../lib/errors.ts";
import { newId } from "../lib/fields.ts";

export default defineAction({
  description: "Points a card to others",
  as: "workflows",
  atomic: true,
  record: false,
  // No `allow`: only code calls it. Off the record: the card's own change is on it, and a row
  // names a card that whoever reads the record may not see.
  run: async (ctx, { card, workflow, links, seen }: {
    card: string;
    workflow: string;
    links: Record<string, string[]>;
    seen: string[];
  }) => {
    const rows = ctx.db.collection<CardLink>("cardLink");
    const at = new Date().toISOString();
    for (const [field, given] of Object.entries(links)) {
      const had = await rows.find({ from: card, field });
      const kept = new Set<string>();
      for (const [n, to] of given.entries()) {
        const row = had.find((r) => r._id === to || r.to === to);
        if (!row && !seen.includes(to)) {
          throw invalid("One of those cards isn't there, or you can't see it.");
        }
        if (row) {
          kept.add(row._id);
          if (row.n !== n) await rows.updateOne({ _id: row._id }, { $set: { n } });
        } else {
          await rows.insertOne({ _id: newId(), workflow, from: card, field, to, n, at });
        }
      }
      const gone = had.filter((r) => !kept.has(r._id)).map((r) => r._id);
      if (gone.length) await rows.deleteMany({ _id: { $in: gone } });
    }
  },
});
