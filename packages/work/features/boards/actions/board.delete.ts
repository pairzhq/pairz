/**
 * `board.delete`: removes a board and every card on it, by an editor of its
 * space (the rules say), in one commit. Conversations that mention it keep
 * what they said.
 */
import { defineAction, people } from "pairz";
import { readOnly, said } from "../lib/errors.ts";
import { boardOf } from "../lib/load.ts";

export default defineAction({
  description: "Deletes a board, with its cards",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    board: string;
  }) => {
    const found = await boardOf(ctx, input.board);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("card").deleteMany({ in: found.in, board: found._id }, {
        writeConcern: { w: 0 },
      });
      const gone = await tx.db.collection("board").deleteOne({ _id: found._id });
      if (!gone.deletedCount) throw readOnly();
    }).catch(said());
    return { deleted: found._id, name: found.name };
  },
});
