/**
 * Has a workflow's cards say who watches it, as it says now (`watch`): each is
 * seen by the spaces it's for and by those. It follows the commit that changed
 * the workflow, a page of cards at a time, each its own commit, so a long
 * workflow's are never one large write; the workflow says how many do so far
 * (`watching`), for whoever looks, until they all do. What's done is skipped, so one
 * stopped halfway goes on from there. A card made meanwhile says it already.
 */
import { defineProcessor } from "pairz";
import type { Card, Workflow } from "../contract.ts";
import { seenBy } from "../lib/whose.ts";

/** How many cards go in one commit. */
const PAGE = 500;

export default defineProcessor({
  on: "workflow.updated",
  where: { "doc.watching": 0, $or: [{ changed: "watch" }, { changed: "watching" }] },
  start: "now",
  // On its own authority: whoever set the workflow up may not see every card.
  as: "workflows",
  key: (event) => String((event.data.doc as { _id: string })._id),
  run: async (ctx, event) => {
    const { _id } = event.data.doc as { _id: string };
    const workflow = await ctx.db.collection<Workflow>("workflow").findOne({ _id });
    if (!workflow || workflow.watching === undefined) return;
    const watch = JSON.stringify(workflow.watch ?? []);
    let after = "";
    for (let done = 0;;) {
      const last = await ctx.transaction(async (tx) => {
        const now = await tx.db.collection<Workflow>("workflow").findOne({ _id });
        // Changed again meanwhile: that change's own pass says it.
        if (!now || JSON.stringify(now.watch ?? []) !== watch) return undefined;
        const page = await tx.db.collection<Card>("card").find({
          workflow: _id,
          _id: { $gt: after },
        }, {
          sort: { _id: 1 },
          limit: PAGE,
          projection: { in: 1, own: 1 },
        });
        const going = page.length === PAGE;
        // By who sees them now: few lists, however many cards.
        const lists = new Map<string, string[]>();
        for (const card of page) {
          const list = seenBy(card.own, now.watch).join("\n");
          if (list !== card.in.join("\n")) {
            lists.set(list, [...lists.get(list) ?? [], card._id]);
          }
        }
        for (const [list, ids] of lists) {
          await tx.db.collection("card").updateMany(
            { _id: { $in: ids } },
            { $set: { in: list.split("\n") } },
            { writeConcern: { w: 0 } },
          );
        }
        await tx.db.collection("workflow").updateOne(
          { _id },
          going ? { $set: { watching: done + PAGE } } : { $unset: { watching: "" } },
          { writeConcern: { w: 0 } },
        );
        return going ? page.at(-1)!._id : undefined;
      });
      if (last === undefined) return;
      after = last;
      done += PAGE;
    }
  },
});
