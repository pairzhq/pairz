/**
 * `card.delete`: removes a card from its workflow, by an editor of its space
 * (the rules say).
 */
import { defineAction, people } from "pairz";
import { readOnly, said } from "../lib/errors.ts";
import { cardOf } from "../lib/load.ts";

export default defineAction({
  description: "Deletes a card",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    card: string;
  }) => {
    const found = await cardOf(ctx, input.card);
    const gone = await ctx.db.collection("card").deleteOne({ _id: found._id }).catch(said());
    if (!gone.deletedCount) throw readOnly();
    return { deleted: found._id, workflow: found.workflow, title: found.title };
  },
});
