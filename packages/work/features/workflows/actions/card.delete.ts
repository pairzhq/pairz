/**
 * `card.delete`: removes a card from its workflow, by someone who may write in
 * every space it's for (the rules say), with every link to or from it.
 */
import { defineAction, people } from "pairz";
import { mustCoverChange } from "pairz/features/spaces/contract";
import { readOnly, said } from "../lib/errors.ts";
import { cardOn } from "../lib/load.ts";

/** Why they can't: it's others' too. */
const SHARED = "You can only delete a card that's yours to change in every space it's for.";

export default defineAction({
  description: "Deletes a card",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    card: string;
  }) => {
    const { card } = await cardOn(ctx, input.card);
    await mustCoverChange(ctx, card.own, card.title);
    const why = card.own.length > 1 || card.own.includes("*") ? SHARED : undefined;
    await ctx.transaction(async (tx) => {
      const gone = await tx.db.collection("card").deleteOne({ _id: card._id });
      if (!gone.deletedCount) throw readOnly(why);
      await tx.call("card.gone", { card: card._id });
    }).catch(said(why));
    return { deleted: card._id, workflow: card.workflow, title: card.title };
  },
});
