/**
 * `card.update`: changes a card, by someone who may write in a space that sees
 * it (the rules say): any of its title, description, assignee (someone in one
 * of them), labels, due date and the workflow's own fields, by their ids, each checked against
 * what it holds; `null` clears one. A card field takes the cards it points to,
 * by their ids, the whole list. Moving it is `card.move`.
 */
import { defineAction, type Infer, people, type TransactionScope } from "pairz";
import { mustCoverChange } from "pairz/features/spaces/contract";
import { invalid, readOnly, said } from "../lib/errors.ts";
import {
  type ASSIGNEE,
  type DESCRIPTION,
  type DUE,
  dueOf,
  keyOf,
  type LABELS,
  labelsOf,
  type TITLE,
} from "../lib/fields.ts";
import { changeCard } from "../lib/links.ts";
import { cardOn, mustBeAmong } from "../lib/load.ts";

export default defineAction({
  description:
    "Changes a card: its title, description, assignee, labels, due date or its workflow's " +
    "own fields (null clears)",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    card: string;
    title?: Infer<typeof TITLE>;
    // Null clears each of these.
    description?: Infer<typeof DESCRIPTION> | null;
    assignee?: Infer<typeof ASSIGNEE> | null;
    labels?: Infer<typeof LABELS> | null;
    due?: Infer<typeof DUE> | null;
    // The workflow's own fields, by their ids; the ones not given stay as they are.
    fields?: Record<string, string | number | boolean | null | string[]>;
  }) => {
    const { card: found } = await cardOn(ctx, input.card);
    await mustCoverChange(ctx, found.own, found.title);
    const set: Record<string, unknown> = {};
    const unset: Record<string, ""> = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw invalid("A card needs a title.");
      set.title = title;
    }
    const description = typeof input.description === "string"
      ? input.description.trim()
      : input.description;
    if (description) set.description = description;
    else if (description !== undefined) unset.description = "";
    if (input.assignee) {
      if (input.assignee !== found.assignee) await mustBeAmong(ctx, found.in, input.assignee);
      set.assignee = input.assignee;
    } else if (input.assignee === null) unset.assignee = "";
    const labels = input.labels ? labelsOf(input.labels) : input.labels;
    if (labels?.length) set.labels = labels;
    else if (labels !== undefined) unset.labels = "";
    if (input.due) set.due = dueOf(input.due);
    else if (input.due === null) unset.due = "";
    set.updatedBy = keyOf(ctx.actor);
    set.updated = new Date().toISOString();
    const save = (db: TransactionScope["db"]) =>
      db.collection("card").updateOne(
        { _id: found._id },
        { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      );
    const fields = input.fields;
    // The workflow is read in the same commit: a value never lands in a field that was just
    // changed.
    const changed = await (fields
      ? ctx.transaction(async (tx) => {
        const { card, workflow } = await cardOn(tx, found._id);
        const { set: values, clear, links, seen } = await changeCard(tx, workflow, fields, card);
        for (const [id, value] of Object.entries(values)) set[`fields.${id}`] = value;
        for (const id of clear) unset[`fields.${id}`] = "";
        const saved = await save(tx.db);
        if (saved.matchedCount && Object.keys(links).length) {
          await tx.call("card.link", { card: card._id, workflow: workflow._id, links, seen });
        }
        return saved;
      })
      : save(ctx.db)).catch(said());
    if (!changed.matchedCount) throw readOnly();
    return { card: found._id, workflow: found.workflow };
  },
});
