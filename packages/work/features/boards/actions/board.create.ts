/**
 * `board.create`: a board in a space, by someone who may write there (the
 * rules say), with the team's usual columns (Backlog, To do, Doing,
 * Blocked, In review, Done) unless it's given its own, and any fields of its
 * own its cards hold.
 */
import { defineAction, type Infer, people } from "pairz";
import type { FieldType } from "../contract.ts";
import { changeFields, onBoard } from "../lib/board-fields.ts";
import { columnsNamed, DEFAULT_COLUMNS } from "../lib/columns.ts";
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
  description: "Makes a board in a space, with the usual columns unless given its own, and " +
    "maybe fields of its own",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    name: Infer<typeof NAME>;
    description?: Infer<typeof DESCRIPTION>;
    // Its columns' names, left to right: at most MOST_COLUMNS (tests/boards/limits.test.ts).
    /**
     * @minItems 1
     * @maxItems 20
     */
    columns?: Infer<typeof COLUMN_NAME>[];
    // Its cards' own fields, in order, a choice with its options' names: at most MOST_FIELDS and
    // MOST_OPTIONS.
    /** @maxItems 30 */
    fields?: {
      name: Infer<typeof FIELD_NAME>;
      type: FieldType;
      required?: boolean;
      /** @maxItems 50 */
      options?: Infer<typeof OPTION_NAME>[];
    }[];
  }) => {
    const name = input.name.trim();
    if (!name) throw invalid("A board needs a name.");
    const names = input.columns?.map((c) => c.trim()).filter(Boolean);
    if (names && new Set(names.map((n) => n.toLowerCase())).size !== names.length) {
      throw invalid("Each column needs a name of its own.");
    }
    const columns = names?.length ? columnsNamed(names) : DEFAULT_COLUMNS.map((c) => ({ ...c }));
    const { fields } = changeFields(
      [],
      (input.fields ?? []).map(({ options, ...field }) => ({
        ...field,
        ...(options ? { options: options.map((o) => ({ name: o })) } : {}),
      })),
    );
    const board = newId();
    const description = input.description?.trim();
    await ctx.db.collection("board").insertOne({
      _id: board,
      in: input.in,
      name,
      ...(description ? { description } : {}),
      columns,
      ...(fields.length ? { fields } : {}),
      by: keyOf(ctx.actor),
      at: new Date().toISOString(),
    }).catch(said("Only editors of a space add boards to it."));
    return { board, name, columns, fields: onBoard({ fields }) };
  },
});
