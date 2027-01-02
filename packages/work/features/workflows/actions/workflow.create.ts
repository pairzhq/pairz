/**
 * `workflow.create`: a workflow where it's made (`in`: a space, `*` for all of
 * them, a channel's for those that see it), by someone who may write in each (the
 * rules say), with the team's usual columns (Backlog, To do, Doing,
 * Blocked, In review, Done) unless it's given its own, and any fields of its
 * own its cards hold.
 */
import { defineAction, type Infer, people } from "pairz";
import { ALL, listOf } from "pairz/features/spaces/contract";
import type { FieldType, Stage } from "../contract.ts";
import { changeFields, onWorkflow } from "../lib/workflow-fields.ts";
import { changeColumns, DEFAULT_COLUMNS } from "../lib/columns.ts";
import { invalid, said } from "../lib/errors.ts";
import {
  type COLUMN_NAME,
  type DESCRIPTION,
  type FIELD_NAME,
  keyOf,
  type NAME,
  newId,
  type OPTION_NAME,
} from "../lib/fields.ts";

export default defineAction({
  description: "Makes a workflow in a space, with the usual columns unless given its own, and " +
    "maybe fields of its own",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    name: Infer<typeof NAME>;
    description?: Infer<typeof DESCRIPTION>;
    // Its columns, left to right, a stage unsaid going by the name: at most MOST_COLUMNS
    // (tests/workflows/limits.test.ts).
    /**
     * @minItems 1
     * @maxItems 20
     */
    columns?: { name: Infer<typeof COLUMN_NAME>; stage?: Stage }[];
    // Its cards' own fields, in order, a choice with its options' names.
    fields?: {
      name: Infer<typeof FIELD_NAME>;
      type: FieldType;
      required?: boolean;
      options?: Infer<typeof OPTION_NAME>[];
      many?: boolean;
      workflow?: string;
    }[];
  }) => {
    const name = input.name.trim();
    if (!name) throw invalid("A workflow needs a name.");
    const columns = input.columns
      ? changeColumns([], input.columns).columns
      : DEFAULT_COLUMNS.map((c) => ({ ...c }));
    const { fields } = changeFields(
      [],
      (input.fields ?? []).map(({ options, ...field }) => ({
        ...field,
        ...(options ? { options: options.map((o) => ({ name: o })) } : {}),
      })),
    );
    const list = await listOf(input.in, ctx);
    const workflow = newId();
    const description = input.description?.trim();
    await ctx.db.collection("workflow").insertOne({
      _id: workflow,
      in: list,
      name,
      ...(description ? { description } : {}),
      columns,
      ...(fields.length ? { fields } : {}),
      by: keyOf(ctx.actor),
      at: new Date().toISOString(),
    }).catch(said(
      list.includes(ALL)
        ? "Only the org's owners and admins make a workflow for all spaces."
        : "Only editors of a space add workflows to it.",
    ));
    return { workflow, name, columns, fields: onWorkflow({ fields }) };
  },
});
