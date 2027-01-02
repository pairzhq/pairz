/**
 * `workflow.seen`: who sees a workflow, as `seen.set` has checked its caller
 * may say. Its cards stay whose they are, so a space that comes off it finds
 * its own again once it's back: until then it sees none of them, as each says
 * (workflow.watched). What goes with the workflow (its columns' actions) hears
 * of it (`workflow.shown`).
 */
import { defineAction } from "pairz";
import type { Seen } from "pairz/features/spaces/contract";
import { workflowOf } from "../lib/load.ts";
import { sayWho } from "../lib/watched.ts";

export default defineAction({
  description: "Says who sees a workflow",
  // Its caller may take their own space off, and no other: `seen.set` has said so.
  as: "workflows",
  // No `allow`: only code calls it (`seen.set`).
  atomic: true,
  run: async (ctx, { id, in: list }: { id: string; in: Seen }) => {
    await ctx.transaction(async (tx) => {
      const workflow = await workflowOf(tx, id);
      const was = workflow.in;
      await tx.db.collection("workflow").updateOne({ _id: id }, {
        $set: { in: list, watching: 0 },
      });
      // Its cards say who sees them: these here, so nobody taken off reads them; the rest of a long
      // one's, workflow.watched.
      await sayWho(tx, { ...workflow, in: list });
      tx.emit("workflow.shown", { workflow: id, was, now: list });
    });
    return { in: list };
  },
});
