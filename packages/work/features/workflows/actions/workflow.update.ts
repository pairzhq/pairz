/**
 * `workflow.update`: changes a workflow, by someone who may write in every
 * space that sees it (the rules say): its name, its description (`null` clears it), whether it's
 * archived, its columns, its cards' own fields, and who sees every card.
 *
 * - **Columns:** the whole list in its new order, each with the id it has
 *   (renamed, moved) or none (new), and the stage of work it stands for when
 *   that changes. A column left out is removed when it's
 *   empty; one with cards only when `into` says which kept column they go to
 *   (where its cards go unless someone says, in their order).
 * - **Fields:** the whole list too (lib/workflow-fields.ts). One left out goes
 *   off the workflow and its cards keep its values, so adding it back shows
 *   them. One can hold something else only when every card's value fits.
 * - **Who sees every card** (`watch`): spaces that see the workflow. Its cards
 *   come to say so after this commit, a page at a time (workflow.watched).
 *
 * Taking off a column or a field that another feature uses (`workflowUses`) is
 * refused as `in_use`, naming what does, unless `confirm`. All in one commit.
 */
import { defineAction, type Infer, people } from "pairz";
import { mustAsk, mustCoverChange } from "pairz/features/spaces/contract";
import type { FieldType, Stage } from "../contract.ts";
import { changeFields, onWorkflow } from "../lib/workflow-fields.ts";
import { changeColumns } from "../lib/columns.ts";
import { invalid, readOnly, said, setUpBy } from "../lib/errors.ts";
import {
  type COLUMN_NAME,
  type DESCRIPTION,
  type FIELD_NAME,
  keyOf,
  type NAME,
  type OPTION_NAME,
} from "../lib/fields.ts";
import { workflowOf } from "../lib/load.ts";
import { unused, usesOf } from "../lib/uses.ts";
import { watchersOf } from "../lib/whose.ts";

export default defineAction({
  description: "Changes a workflow: its name, description, columns, its cards' own fields, who " +
    "sees every card, or whether it's archived",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    workflow: string;
    name?: Infer<typeof NAME>;
    description?: Infer<typeof DESCRIPTION> | null;
    archived?: boolean;
    // At most MOST_COLUMNS (tests/workflows/limits.test.ts).
    /**
     * @minItems 1
     * @maxItems 20
     */
    columns?: { id?: string; name: Infer<typeof COLUMN_NAME>; stage?: Stage }[];
    // Where a removed column's cards go: a column the workflow keeps.
    into?: string;
    // What a field with an id doesn't say stays as it was.
    fields?: {
      id?: string;
      name: Infer<typeof FIELD_NAME>;
      type?: FieldType;
      required?: boolean;
      options?: { id?: string; name: Infer<typeof OPTION_NAME> }[];
      // A card field's: whether it points to several, and only to cards of one workflow (null: any).
      many?: boolean;
      workflow?: string | null;
    }[];
    // The spaces that see every card, among those that see the workflow.
    watch?: string[];
    // Yes to taking off what something uses.
    confirm?: boolean;
  }) => {
    const found = await workflowOf(ctx, input.workflow);
    const name = input.name?.trim();
    if (input.name !== undefined && !name) throw invalid("A workflow needs a name.");
    const description = typeof input.description === "string"
      ? input.description.trim()
      : input.description;
    await mustCoverChange(ctx, found.in, found.name);
    const relisted = !!(input.columns || input.fields);
    const watch = input.watch && watchersOf(input.watch, found);
    // Whoever sees every card from now on sees those of other spaces: an agent asks first.
    if (watch?.some((one) => !found.watch?.includes(one))) await mustAsk(ctx, watch, found.name);
    // Read before the commit, and said only to someone who may make the change.
    const uses = relisted && !input.confirm ? await usesOf(ctx, found) : [];
    const unset = {
      ...(description === null || description === "" ? { description: "" } : {}),
      ...(input.archived === false ? { archived: "" } : {}),
      ...(watch && !watch.length ? { watch: "" } : {}),
    };
    const by = { updatedBy: keyOf(ctx.actor), updated: new Date().toISOString() };
    const done = await ctx.transaction(async (tx) => {
      // As it is in this commit: what someone else just added isn't lost.
      const was = relisted ? await workflowOf(tx, found._id) : found;
      const change = input.columns ? changeColumns(was.columns, input.columns) : undefined;
      const fields = input.fields ? changeFields(was.fields ?? [], input.fields) : undefined;
      const into = input.into ? change?.columns.find((c) => c.id === input.into) : undefined;
      if (input.into && !into) {
        throw invalid("Cards can only go to a column the workflow keeps.");
      }
      const now = {
        columns: change?.columns ?? was.columns,
        fields: onWorkflow({ fields: fields?.fields ?? was.fields }),
      };
      const changed = await tx.db.collection("workflow").updateOne({ _id: found._id }, {
        $set: {
          ...(name ? { name } : {}),
          ...(description ? { description } : {}),
          ...(change ? { columns: change.columns } : {}),
          ...(fields ? { fields: fields.fields } : {}),
          ...(input.archived ? { archived: found.archived ?? by.updated } : {}),
          ...(watch ? { ...(watch.length ? { watch } : {}), watching: 0 } : {}),
          ...by,
        },
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      });
      if (!changed.matchedCount) throw readOnly(setUpBy(found.in));
      unused(uses, { columns: change?.removed ?? [], fields: fields?.removed ?? [] });
      const { moved } = change?.removed.length || fields?.retyped.length
        ? await tx.call<{ moved: number }>("card.follow", {
          workflow: found._id,
          was: was.columns,
          retyped: fields?.retyped ?? [],
          ...(into ? { into: into.id } : {}),
          by: by.updatedBy,
        })
        : { moved: 0 };
      return { ...now, moved };
    }).catch(said(setUpBy(found.in)));
    return {
      workflow: found._id,
      name: name ?? found.name,
      columns: done.columns,
      fields: done.fields,
      ...(done.moved ? { moved: done.moved } : {}),
    };
  },
});
