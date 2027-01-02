/**
 * `workflow.delete`: removes a workflow and every card in it, whoever's they
 * are, by someone who may write in every space that sees it (the rules say),
 * in one commit. Conversations that mention it keep what they said.
 */
import { defineAction, people } from "pairz";
import { mustCoverChange } from "pairz/features/spaces/contract";
import { readOnly, said, setUpBy } from "../lib/errors.ts";
import { workflowOf } from "../lib/load.ts";

export default defineAction({
  description: "Deletes a workflow, with its cards",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    workflow: string;
  }) => {
    const found = await workflowOf(ctx, input.workflow);
    await mustCoverChange(ctx, found.in, found.name);
    await ctx.transaction(async (tx) => {
      const gone = await tx.db.collection("workflow").deleteOne({ _id: found._id });
      if (!gone.deletedCount) throw readOnly(setUpBy(found.in));
      await tx.call("card.gone", { workflow: found._id });
    }).catch(said(setUpBy(found.in)));
    return { deleted: found._id, name: found.name };
  },
});
