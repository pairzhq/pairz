/**
 * Has a workflow's cards say who sees them, as it says now (`in`, `watch`): the
 * spaces each is for and those that see every card, of those that see the workflow. It follows the commit that changed
 * the workflow, a page of cards at a time, each its own commit, so a long
 * workflow's are never one large write; the workflow says how many do so far
 * (`watching`), for whoever looks, until they all do. What's done is skipped, so one
 * stopped halfway goes on from there. A card made meanwhile says it already.
 */
import { defineProcessor } from "pairz";
import type { Workflow } from "../contract.ts";
import { sayWho } from "../lib/watched.ts";

export default defineProcessor({
  on: "workflow.updated",
  where: {
    "doc.watching": 0,
    $or: [{ changed: "watch" }, { changed: "watching" }, { changed: "in" }],
  },
  start: "now",
  // On its own authority: whoever set the workflow up may not see every card.
  as: "workflows",
  key: (event) => String((event.data.doc as { _id: string })._id),
  run: async (ctx, event) => {
    const { _id } = event.data.doc as { _id: string };
    const workflow = await ctx.db.collection<Workflow>("workflow").findOne({ _id });
    if (!workflow || workflow.watching === undefined) return;
    const saying = (now: Workflow) => JSON.stringify([now.in, now.watch ?? []]);
    const said = saying(workflow);
    let next: Awaited<ReturnType<typeof sayWho>> = { after: "", done: 0 };
    while (next) {
      const from: typeof next = next;
      next = await ctx.transaction(async (tx): Promise<typeof next> => {
        const now = await tx.db.collection<Workflow>("workflow").findOne({ _id });
        // Changed again meanwhile: that change's own pass says it.
        return now && saying(now) === said ? await sayWho(tx, now, from) : undefined;
      });
    }
  },
});
