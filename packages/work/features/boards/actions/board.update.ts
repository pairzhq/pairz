/**
 * `board.update`: changes a board, by an editor of its space (the rules
 * say): its name, its description (`null` clears it), whether it's
 * archived, its columns and its cards' own fields.
 *
 * - **Columns:** the whole list in its new order, each with the id it has
 *   (renamed, moved) or none (new), and the stage of work it stands for when
 *   that changes (one that becomes a finished column has its latest cards put
 *   first). A column left out is removed when it's
 *   empty; one with cards only when `into` says which kept column they go to
 *   (where its cards go unless someone says, in their order).
 * - **Fields:** the whole list too (lib/board-fields.ts). One left out goes
 *   off the board and its cards keep its values, so adding it back shows
 *   them. One can hold something else only when every card's value fits.
 *
 * Taking off a column or a field that another feature uses (`boardUses`) is
 * refused as `in_use`, naming what does, unless `confirm`. All in one commit.
 */
import { defineAction, type Infer, people, type TransactionScope } from "pairz";
import type { Board, Card, FieldType, Stage } from "../contract.ts";
import {
  changeFields,
  type FieldsChange,
  fits,
  leaves,
  onBoard,
  TYPES,
} from "../lib/board-fields.ts";
import { changeColumns } from "../lib/columns.ts";
import { invalid, readOnly, said } from "../lib/errors.ts";
import {
  type COLUMN_NAME,
  type DESCRIPTION,
  type FIELD_NAME,
  keyOf,
  type NAME,
  type OPTION_NAME,
} from "../lib/fields.ts";
import { boardOf, turned } from "../lib/load.ts";
import { byOrder, STEP, usual } from "../lib/order.ts";
import { unused, usesOf } from "../lib/uses.ts";

export default defineAction({
  description: "Changes a board: its name, description, columns, its cards' own fields, or " +
    "whether it's archived",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    board: string;
    name?: Infer<typeof NAME>;
    description?: Infer<typeof DESCRIPTION> | null;
    archived?: boolean;
    // At most MOST_COLUMNS (tests/boards/limits.test.ts).
    /**
     * @minItems 1
     * @maxItems 20
     */
    columns?: { id?: string; name: Infer<typeof COLUMN_NAME>; stage?: Stage }[];
    // Where a removed column's cards go: a column the board keeps.
    into?: string;
    // What a field with an id doesn't say stays as it was.
    fields?: {
      id?: string;
      name: Infer<typeof FIELD_NAME>;
      type?: FieldType;
      required?: boolean;
      options?: { id?: string; name: Infer<typeof OPTION_NAME> }[];
    }[];
    // Yes to taking off what something uses.
    confirm?: boolean;
  }) => {
    const found = await boardOf(ctx, input.board);
    const name = input.name?.trim();
    if (input.name !== undefined && !name) throw invalid("A board needs a name.");
    const description = typeof input.description === "string"
      ? input.description.trim()
      : input.description;
    const relisted = !!(input.columns || input.fields);
    // Read before the commit, and said only to someone who may make the change.
    const uses = relisted && !input.confirm ? await usesOf(ctx, found) : [];
    const unset = {
      ...(description === null || description === "" ? { description: "" } : {}),
      ...(input.archived === false ? { archived: "" } : {}),
    };
    const by = { updatedBy: keyOf(ctx.actor), updated: new Date().toISOString() };
    const done = await ctx.transaction(async (tx) => {
      // As it is in this commit: what someone else just added isn't lost.
      const was = relisted ? await boardOf(tx, found._id) : found;
      const change = input.columns ? changeColumns(was.columns, input.columns) : undefined;
      const fields = input.fields ? changeFields(was.fields ?? [], input.fields) : undefined;
      const removed = change?.removed.map((c) => c.id) ?? [];
      const into = input.into ? change?.columns.find((c) => c.id === input.into) : undefined;
      if (input.into && !into) {
        throw invalid("Cards can only go to a column the board keeps.");
      }
      const now = {
        columns: change?.columns ?? was.columns,
        fields: onBoard({ fields: fields?.fields ?? was.fields }),
      };
      const changed = await tx.db.collection("board").updateOne({ _id: found._id }, {
        $set: {
          ...(name ? { name } : {}),
          ...(description ? { description } : {}),
          ...(change ? { columns: change.columns } : {}),
          ...(fields ? { fields: fields.fields } : {}),
          ...(input.archived ? { archived: found.archived ?? by.updated } : {}),
          ...by,
        },
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      });
      if (!changed.matchedCount) throw readOnly();
      unused(uses, { columns: change?.removed ?? [], fields: fields?.removed ?? [] });
      for (const retyped of fields?.retyped ?? []) await stillFit(tx, was, retyped);
      // The removed columns' cards, read in the commit that removes them, so none is left behind.
      const stranded = removed.length
        ? byOrder(
          await tx.db.collection<Card>("card").find({
            in: found.in,
            board: found._id,
            column: { $in: removed },
          }),
        )
        : [];
      if (stranded.length && !into) {
        const full = change!.removed.filter((c) => stranded.some((s) => s.column === c.id));
        const one = full.length === 1;
        throw Object.assign(
          new Error(
            `${full.map((c) => `“${c.name}”`).join(", ")} still ${one ? "has" : "have"} ` +
              `${stranded.length === 1 ? "a card" : "cards"}: move ${
                stranded.length === 1 ? "it" : "them"
              } first, or say which column ${stranded.length === 1 ? "it goes" : "they go"} to.`,
          ),
          { code: "not_empty", cards: stranded.length },
        );
      }
      for (const column of change?.columns ?? []) {
        const before = was.columns.find((c) => c.id === column.id);
        if (before && before.stage !== "done" && column.stage === "done") {
          await turned(tx, found, column.id);
        }
      }
      if (!stranded.length || !into) return { ...now, moved: 0 };
      // The first column's cards, sent past the one that's first now, leave it as any card does.
      if (into.id !== now.columns[0].id) {
        for (const card of stranded.filter((c) => c.column === was.columns[0].id)) {
          leaves({ columns: was.columns, fields: now.fields }, card);
        }
      }
      // Where cards go there, in the order they had, column by column.
      const top = usual(into) === "top";
      const [end] = await tx.db.collection<Card>("card").find(
        { in: found.in, board: found._id, column: into.id },
        { sort: { order: top ? 1 : -1 }, limit: 1 },
      );
      let order = top ? (end?.order ?? STEP) - stranded.length * STEP : (end?.order ?? 0) + STEP;
      const cards = tx.db.collection("card");
      for (const column of change!.removed) {
        for (const card of stranded.filter((c) => c.column === column.id)) {
          await cards.updateOne(
            { _id: card._id },
            { $set: { column: into.id, order, ...by } },
            { writeConcern: { w: 0 } },
          );
          order += STEP;
        }
      }
      return { ...now, moved: stranded.length };
    }).catch(said());
    return {
      board: found._id,
      name: name ?? found.name,
      columns: done.columns,
      fields: done.fields,
      ...(done.moved ? { moved: done.moved } : {}),
    };
  },
});

/** Refuses a field's new type while cards hold values that don't fit it, saying how many. */
async function stillFit(
  tx: TransactionScope,
  board: Board,
  retyped: FieldsChange["retyped"][number],
): Promise<void> {
  const { was, now } = retyped;
  const cards = await tx.db.collection<Card>("card").find({
    in: board.in,
    board: board._id,
    [`fields.${was.id}`]: { $exists: true },
  }, { projection: { fields: 1 } });
  const amiss = cards.filter((c) => !fits(retyped, c.fields![was.id])).length;
  if (!amiss) return;
  throw invalid(
    `“${was.name}” can't become ${TYPES[now.type]} yet: ${
      amiss === 1 ? "a card holds a value that doesn't" : `${amiss} cards hold values that don't`
    } fit. Change or clear ${amiss === 1 ? "it" : "those"} first.`,
  );
}
