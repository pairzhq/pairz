/**
 * `card.follow`: what changing a workflow's columns and fields does to its
 * cards, every space's: those of a column that's taken off go `into` another
 * (where its cards go unless someone says, in their order), and a field holds something
 * else only when every card's value fits. Only `workflow.update` calls it, in
 * its commit, once its caller may set the workflow up; a card they don't see
 * (of a space that came off the workflow) it tells of without a name.
 */
import { type Context, defineAction } from "pairz";
import type { Card, Workflow, WorkflowField } from "../contract.ts";
import type { CardLink } from "../collections/cardLink.ts";
import { fits, leaves, TYPES } from "../lib/workflow-fields.ts";
import { invalid } from "../lib/errors.ts";
import { shownIn, STEP, usual } from "../lib/order.ts";
import { ownOf } from "../lib/whose.ts";

type Retyped = { was: WorkflowField; now: WorkflowField };

export default defineAction({
  description: "Takes a workflow's cards along as its columns and fields change",
  as: "workflows",
  atomic: true,
  // No `allow`: only code calls it.
  run: async (ctx, { workflow: id, was, retyped, into, by }: {
    workflow: string;
    // Its columns as they were.
    was: Workflow["columns"];
    retyped: Retyped[];
    into?: string;
    by: string;
  }): Promise<{ moved: number }> => {
    const cards = ctx.db.collection<Card>("card");
    const workflow = (await ctx.db.collection<Workflow>("workflow").findOne({ _id: id }))!;
    for (const change of retyped) await stillFit(ctx, workflow, change);
    const removed = was.filter((c) => !workflow.columns.some((kept) => kept.id === c.id));
    if (!removed.length) return { moved: 0 };
    // Read in the commit that removes them, so none is left behind.
    const stranded = await cards.find({
      workflow: id,
      $or: removed.map((c) => ({ column: c.id })),
    });
    if (!stranded.length) return { moved: 0 };
    const to = workflow.columns.find((c) => c.id === into);
    if (!to) {
      const full = removed.filter((c) => stranded.some((s) => s.column === c.id));
      const one = stranded.length === 1;
      throw Object.assign(
        new Error(
          `${full.map((c) => `“${c.name}”`).join(", ")} still ${
            full.length === 1 ? "has" : "have"
          } ${one ? "a card" : "cards"}: move ${one ? "it" : "them"} first, or say which column ${
            one ? "it goes" : "they go"
          } to.`,
        ),
        { code: "not_empty", cards: stranded.length },
      );
    }
    // The first column's cards, sent past the one that's first now, leave it as any card does.
    if (to.id !== workflow.columns[0].id) {
      const leaving = stranded.filter((c) => c.column === was[0].id);
      const linked = (workflow.fields ?? []).some((f) => f.required && f.type === "card")
        ? await ctx.db.collection<CardLink>("cardLink").find({
          from: { $in: leaving.map((c) => c._id) },
        })
        : [];
      for (const card of leaving) {
        leaves(
          { columns: was, fields: workflow.fields },
          ownOf(card.own, workflow.in) ? card : { ...card, title: "A card you can't see" },
          linked.filter((row) => row.from === card._id).map((row) => row.field),
        );
      }
    }
    // Where cards go there, and as they showed, column by column.
    const going = removed.flatMap((column) =>
      shownIn(column, stranded.filter((c) => c.column === column.id))
    );
    if (usual(to) === "top") going.reverse();
    const [last] = await cards.find({ workflow: id, column: to.id }, {
      sort: { order: -1 },
      limit: 1,
    });
    let order = (last?.order ?? 0) + STEP;
    const updated = new Date().toISOString();
    for (const card of going) {
      await cards.updateOne(
        { _id: card._id },
        { $set: { column: to.id, order, updatedBy: by, updated } },
        { writeConcern: { w: 0 } },
      );
      order += STEP;
    }
    return { moved: stranded.length };
  },
});

/** Refuses a field's new type while cards hold values that don't fit it, saying how many. */
async function stillFit(ctx: Context, workflow: Workflow, retyped: Retyped): Promise<void> {
  const { was, now } = retyped;
  // What a card field points to is never something else.
  const amiss = was.type === "card"
    ? new Set(
      (await ctx.db.collection<CardLink>("cardLink").find({
        workflow: workflow._id,
        field: was.id,
      })).map((row) => row.from),
    ).size
    : (await ctx.db.collection<Card>("card").find({
      workflow: workflow._id,
      [`fields.${was.id}`]: { $exists: true },
    }, { projection: { fields: 1 } })).filter((c) => !fits(retyped, c.fields![was.id])).length;
  if (!amiss) return;
  throw invalid(
    `“${was.name}” can't become ${TYPES[now.type]} yet: ${
      amiss === 1 ? "a card holds a value that doesn't" : `${amiss} cards hold values that don't`
    } fit. Change or clear ${amiss === 1 ? "it" : "those"} first.`,
  );
}
