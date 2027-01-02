/**
 * `card.create`: a card in a workflow, by someone who may write in every space
 * it's for (the rules say): its title, whose it is (`in`: the spaces it's for;
 * the workflow's own, when it has one), and maybe its column (the first, unless given), where in
 * it (`at`: unless given, the top of a finished column, the bottom of any
 * other), its description, assignee (someone in a space that sees it), labels, due date
 * and the workflow's own fields (by their ids). A card made past the first
 * column needs what the workflow requires, as one that leaves it does. The workflow
 * is read in the same commit, so the card never lands in a column, or holds a
 * field, that was just removed.
 */
import { defineAction, type Infer, people } from "pairz";
import { ALL, only } from "pairz/features/spaces/contract";
import type { Workflow } from "../contract.ts";
import { leaves } from "../lib/workflow-fields.ts";
import { forbidden, invalid, notFound } from "../lib/errors.ts";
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
import { changeCard } from "../lib/links.ts";
import { mustBeAmong, workflowOf } from "../lib/load.ts";
import { ownOf, seenBy } from "../lib/whose.ts";

export default defineAction({
  description: "Adds a card to a workflow: a title, and maybe the spaces it's for, its column, " +
    "description, assignee, labels, due date and the workflow's own fields",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    workflow: string;
    title: Infer<typeof TITLE>;
    // Whose it is: spaces that see the workflow, or `*`. Needed when several do.
    in?: string[];
    // Its column's id: the workflow's first column, unless given.
    column?: string;
    at?: Infer<typeof POSITION>;
    description?: Infer<typeof DESCRIPTION>;
    assignee?: Infer<typeof ASSIGNEE>;
    labels?: Infer<typeof LABELS>;
    due?: Infer<typeof DUE>;
    // The workflow's own fields, by their ids: a card field's, the ids of the cards it points to.
    fields?: Record<string, string | number | boolean | null | string[]>;
  }) => {
    const title = input.title.trim();
    if (!title) throw invalid("A card needs a title.");
    const known = await workflowOf(ctx, input.workflow);
    const given = input.in ?? (only(known.in) ? known.in : undefined);
    if (!given) {
      throw invalid(`Several spaces see “${known.name}”: say which of them this card is for.`);
    }
    const own = ownOf(given, known.in);
    if (!own) throw invalid(`A card is for spaces that see its workflow, “${known.name}”.`);
    if (input.assignee) await mustBeAmong(ctx, seenBy(own, known.watch), input.assignee);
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
      const { set: fields, links, seen } = await changeCard(tx, workflow, input.fields ?? {});
      if (column.id !== workflow.columns[0].id) {
        leaves(workflow, { title, fields }, Object.keys(links).filter((f) => links[f].length));
      }
      const { order } = await tx.call<{ order: number }>("card.place", {
        workflow: workflow._id,
        column: column.id,
        ...(input.at ? { at: input.at } : {}),
      });
      await tx.db.collection("card").insertOne({
        _id: card,
        in: seenBy(own, workflow.watch),
        own,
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
      if (Object.keys(links).length) {
        await tx.call("card.link", { card, workflow: workflow._id, links, seen });
      }
      return { column, order, workflow };
    }).catch((error) => {
      throw (error as { code?: string }).code !== "forbidden" ? error : forbidden(
        own.includes(ALL)
          ? "Only the org's owners and admins make a card for all spaces: say which space it's for."
          : "You can only make a card for spaces you may change.",
      );
    });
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
