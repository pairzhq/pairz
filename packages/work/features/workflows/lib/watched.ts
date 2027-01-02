/**
 * Who sees each card of a workflow, said on them as the workflow says it now (whose.ts's `seenBy`),
 * a page at a time.
 */
import type { TransactionScope } from "pairz";
import type { Card, Workflow } from "../contract.ts";
import { seenBy } from "./whose.ts";

/** How many cards go in one commit. */
const PAGE = 500;

/**
 * One page of a workflow's cards, from the one after `after`, in the commit given, once `done` are:
 * the last of it, when there may be more. The workflow says how many are done (`watching`), until
 * all are.
 */
export async function sayWho(
  tx: Pick<TransactionScope, "db">,
  workflow: Pick<Workflow, "_id" | "in" | "watch">,
  { after = "", done = 0 } = {},
): Promise<{ after: string; done: number } | undefined> {
  const { _id } = workflow;
  const cards = tx.db.collection<Card>("card");
  const page = await cards.find({ workflow: _id, _id: { $gt: after } }, {
    sort: { _id: 1 },
    limit: PAGE,
    projection: { in: 1, own: 1 },
  });
  // By who sees them now: few lists, however many cards.
  const lists = new Map<string, { list: string[]; ids: string[] }>();
  for (const card of page) {
    const list = seenBy(card.own, workflow);
    const key = list.join("\n");
    if (key === card.in.join("\n")) continue;
    const same = lists.get(key) ?? { list, ids: [] };
    lists.set(key, { list, ids: [...same.ids, card._id] });
  }
  for (const { list, ids } of lists.values()) {
    await cards.updateMany({ _id: { $in: ids } }, { $set: { in: list } }, {
      writeConcern: { w: 0 },
    });
  }
  const next = page.length === PAGE ? { after: page.at(-1)!._id, done: done + PAGE } : undefined;
  await tx.db.collection("workflow").updateOne(
    { _id },
    next ? { $set: { watching: next.done } } : { $unset: { watching: "" } },
    { writeConcern: { w: 0 } },
  );
  return next;
}
