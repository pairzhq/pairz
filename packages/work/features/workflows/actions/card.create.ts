/**
 * `card.create`: a card in a workflow, by an editor of its space (the rules
 * say): its title, and maybe its column (the first, unless given), where in
 * it (`at`: unless given, the top of a finished column, the bottom of any
 * other), its description, assignee (someone in the space), labels, due date
 * and the workflow's own fields (by their ids). A card made past the first
 * column needs what the workflow requires, as one that leaves it does. The workflow
 * is read in the same commit, so the card never lands in a column, or holds a
 * field, that was just removed.
 */
import { defineAction, type Infer, people } from "pairz";
import type { Card, Workflow } from "../contract.ts";
import { changeValues, leaves } from "../lib/workflow-fields.ts";
import { invalid, notFound, said } from "../lib/errors.ts";
import {
  type ASSIGNEE,
  type DESCRIPTION,
  type DUE,
  dueOf,
  keyOf,
  type LABELS,
  labelsOf,
  newId,
  type POSITION,
  type TITLE,
} from "../lib/fields.ts";
import { inSpace, workflowOf } from "../lib/load.ts";
import { placeIn, STEP, usual } from "../lib/order.ts";

export default defineAction({
  description: "Adds a card to a workflow: a title, and maybe its column, description, assignee, " +
    "labels, due date and the workflow's own fields",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    workflow: string;
    title: Infer<typeof TITLE>;
    // Its column's id: the workflow's first column, unless given.
    column?: string;
    at?: Infer<typeof POSITION>;
    description?: Infer<typeof DESCRIPTION>;
    assignee?: Infer<typeof ASSIGNEE>;
    labels?: Infer<typeof LABELS>;
    due?: Infer<typeof DUE>;
    // The workflow's own fields, by their ids.
    fields?: Record<string, string | number | boolean | null>;
  }) => {
    const title = input.title.trim();
    if (!title) throw invalid("A card needs a title.");
    const known = await workflowOf(ctx, input.workflow);
    if (input.assignee) await inSpace(ctx, known.in, input.assignee);
    const due = input.due ? dueOf(input.due) : undefined;
    const labels = input.labels ? labelsOf(input.labels) : [];
    const description = input.description?.trim();
    const card = newId();
    const at = new Date().toISOString();
    const placed = await ctx.transaction(async (tx) => {
      const workflow = await tx.db.collection<Workflow>("workflow").findOne({ _id: known._id });
      if (!workflow) throw notFound("That workflow was just deleted.");
      const column = input.column
        ? workflow.columns.find((c) => c.id === input.column)
        : workflow.columns[0];
      if (!column) {
        throw invalid(`“${workflow.name}” has no column “${input.column}”.`);
      }
      const fields = changeValues(workflow, input.fields ?? {}).set;
      if (column.id !== workflow.columns[0].id) leaves(workflow, { title, fields });
      const place = placeIn(column, { at: input.at ?? usual(column) });
      const top = "at" in place && place.at === "top";
      const [end] = await tx.db.collection<Card>("card").find(
        { in: workflow.in, workflow: workflow._id, column: column.id },
        { sort: { order: top ? 1 : -1 }, limit: 1 },
      );
      const order = end ? end.order + (top ? -STEP : STEP) : STEP;
      await tx.db.collection("card").insertOne({
        _id: card,
        in: workflow.in,
        workflow: workflow._id,
        column: column.id,
        order,
        title,
        ...(description ? { description } : {}),
        ...(input.assignee ? { assignee: input.assignee } : {}),
        ...(labels.length ? { labels } : {}),
        ...(due ? { due } : {}),
        ...(Object.keys(fields).length ? { fields } : {}),
        by: keyOf(ctx.actor),
        at,
      });
      return { column, order, workflow };
    }).catch(said());
    return {
      card,
      workflow: placed.workflow._id,
      column: placed.column.id,
      columnName: placed.column.name,
      order: placed.order,
      title,
    };
  },
});
