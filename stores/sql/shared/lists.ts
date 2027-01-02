/**
 * Indexes on a field that holds a list, in a SQL store: a table for each,
 * with a row for each value of each document's list, beside what the index's
 * other fields hold (`k0`, `k1`…, in the index's order), the document's `id`
 * and its place (`n`, for ties). No SQL index holds many entries of one row,
 * so the store keeps these rows itself, in whatever writes the document.
 *
 * They are an index: made from the documents, and only ever from them. What
 * copies or exports a store's rows leaves them out, and the store makes them
 * again where they may have been left behind (`lx_kept` says up to which of
 * the owner's epochs each was kept: an older release, or one of the app that doesn't
 * declare the index, doesn't keep it).
 *
 * How a read uses one is runtime/lists.ts's; here is the SQL of it.
 */
import type { ListRead } from "../../../runtime/lists.ts";
import type { FindOptions, IndexSpec, ScalarType } from "../../../runtime/store.ts";
import { type Bind, type Dialect, page, partial, type Scalars, where } from "./filter.ts";

/** An index that holds a list, as a store keeps it. */
export type ListIndex = IndexSpec & { collection: string; name: string };

/** The tables' names all start so; the one that says up to when each was kept. */
export const ENTRIES = "lx_";
export const KEPT = `${ENTRIES}kept`;

/** The place of the list among an index's fields. */
const listOf = (index: IndexSpec) => index.fields.findIndex((field) => field.list);

/** An entry's columns, in the index's order, and the one with the list's value. */
export const columns = (index: IndexSpec) => index.fields.map((_, i) => `k${i}`);
export const valueColumn = (index: IndexSpec) => `k${listOf(index)}`;

/** What a SQL engine says its own way about lists. */
export type Lists = {
  dialect: Dialect;
  /** What every condition on an entry starts with (`tenant = … AND `), if anything. */
  scope: string;
  /** An entries' table, named whole. */
  table(name: string): string;
  /** FROM, and the conditions that keep to a collection's documents, by this name. */
  documents(collection: string, as: string): string;
  /** Whether a document is one of those whose `id` this selects: each looked up, whatever it costs. */
  found(select: string): string;
  /** JOIN of `p`, a page's entries, and the document of each (`d.doc`), looked up one by one. */
  join(collection: string): string;
  /**
   * The values of a list at a path of `x.doc`, one a row: FROM what, each's value, and when it's
   * one of `type`. A value that isn't in a list is a list of it.
   */
  values(path: string, type: ScalarType): { from: string; value: string; when: string };
  /**
   * For each of `values` apart, as SQL `top` makes of one: the first of its
   * entries, `columns` of each.
   */
  each(
    values: unknown[],
    type: ScalarType,
    columns: string[],
    table: string,
    top: (columns: string, value: string) => string,
    bind: Bind,
  ): string;
};

/** The entries (`n, id, k0…`) of the documents `from` yields (`n, id, doc`). */
export function entriesOf(index: ListIndex, from: string, sql: Lists, scalars: Scalars): string {
  const { path, type } = index.fields[listOf(index)];
  const each = sql.values(path, type);
  const some = index.where ? ` AND ${partial(index.where.filter, sql.dialect, scalars)}` : "";
  return `SELECT x.n, x.id, ${
    index.fields.map((field) =>
      field.list ? each.value : sql.dialect.scalar(field.path, field.type)
    )
      .map((of, i) => `${of} AS k${i}`).join(", ")
  } FROM (${from}) x CROSS JOIN ${each.from} WHERE ${each.when}${some}`;
}

/** A dialect that reads an index's scalar fields from its entries. */
const onEntries = (index: IndexSpec, dialect: Dialect): Dialect => ({
  ...dialect,
  scalar: (path) => `k${index.fields.findIndex((field) => field.path === path)}`,
});

const typed = (index: IndexSpec): Scalars =>
  new Map(index.fields.flatMap(({ path, type, list }) => list ? [] : [[path, type] as const]));

/** The conditions that keep to a read's entries; `value`: to those of one value of the list. */
function within({ index, keys, entry }: ListRead, sql: Lists, bind: Bind, value?: string) {
  const at = listOf(index);
  const held = keys.map((values, i) => {
    const { type } = index.fields[i];
    return i === at && value
      ? `k${i} = ${value}`
      : values.length === 1
      ? `k${i} = ${sql.dialect.operand(type, values[0], bind)}`
      : sql.dialect.oneOf(`k${i}`, type, values, bind);
  });
  return `${sql.scope}${held.join(" AND ")} AND ${
    where(entry, onEntries(index, sql.dialect), bind, typed(index))
  }`;
}

/** What a read through an index that holds a list asks of documents: a condition. */
export const among = (
  read: ListRead<ListIndex>,
  sql: Lists,
  bind: Bind,
  scalars?: Scalars,
): string =>
  `${
    sql.found(`SELECT id FROM ${sql.table(read.index.name)} WHERE ${within(read, sql, bind)}`)
  } AND ${where(read.rest, sql.dialect, bind, scalars)}`;

/**
 * A page of documents in the order of an index that holds a list. The first
 * entries of each value (as many as the page could need), in that order, a
 * document found by two of them once; then the page's documents alone are read.
 */
export function pageOf(
  read: ListRead<ListIndex>,
  options: FindOptions,
  sql: Lists,
  bind: Bind,
  scalars?: Scalars,
): string {
  const { index, keys, rest } = read;
  const table = sql.table(index.name);
  const { type } = index.fields[listOf(index)];
  const values = keys[listOf(index)];
  const order = Object.keys(options.sort!).map((path) =>
    `k${index.fields.findIndex((field) => field.path === path)}`
  );
  const found = ["n", "id", ...order];
  const paged = (limits: FindOptions, from = "") => {
    const entries = onEntries(index, sql.dialect);
    return page(
      { ...limits, sort: options.sort },
      {
        ...entries,
        scalar: (path, type) => from + entries.scalar(path, type),
        natural: `${from}n`,
      },
      bind,
      typed(index),
    );
  };
  const asked = Object.keys(rest).length
    ? ` AND (SELECT ${where(rest, sql.dialect, bind, scalars)} FROM ${
      sql.documents(index.collection, "d")
    } AND d.id = e.id)`
    : "";
  const top = (columns: string, limits: FindOptions, value?: string) =>
    `SELECT ${columns} FROM ${table} e WHERE ${within(read, sql, bind, value)}${asked}${
      paged(limits)
    }`;
  const first = { limit: (options.skip ?? 0) + options.limit! };
  const entries = values.length === 1
    ? top(found.join(", "), options)
    : sql.each(values, type, found, table, (columns, value) => top(columns, first, value), bind) +
      paged(options);
  return `SELECT d.doc FROM (${entries}) p ${sql.join(index.collection)}${paged({}, "p.")}`;
}
