/**
 * `workflow.delete`: removes a workflow and every card in it, by an editor of its
 * space (the rules say), in one commit. Conversations that mention it keep
 * what they said.
 */
import { defineAction, people } from "pairz";
import { readOnly, said } from "../lib/errors.ts";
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
    await ctx.transaction(async (tx) => {
      await tx.db.collection("card").deleteMany({ in: found.in, workflow: found._id }, {
        writeConcern: { w: 0 },
      });
      const gone = await tx.db.collection("workflow").deleteOne({ _id: found._id });
      if (!gone.deletedCount) throw readOnly();
    }).catch(said());
    return { deleted: found._id, name: found.name };
  },
});
