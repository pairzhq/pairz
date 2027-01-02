/**
 * Indexes that hold a list, in SQLite (see ../shared/lists.ts): their
 * tables, and the entries in them, which each write of a document keeps
 * (`keep`), in its transaction.
 *
 * They're made as the store's owner starts (`settle`), unless the owner
 * before it kept them: one of an older release, or of an app that doesn't
 * declare the index, doesn't.
 */
import type { Scalars } from "../shared/filter.ts";
import {
  columns,
  ENTRIES,
  entriesOf,
  KEPT,
  type ListIndex,
  type Lists,
  valueColumn,
} from "../shared/lists.ts";
import { each, KINDS, pathOf, sqlite } from "./dialect.ts";

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const table = (name: string) => `main.${name}`;

/** How a list's entries are written and read here. */
const sql: Lists = {
  dialect: sqlite,
  scope: "",
  table,
  documents: (collection, as) => `main.nodes ${as} WHERE ${as}.collection = ${literal(collection)}`,
  found: (select) => `id IN (${select})`,
  join: (collection) =>
    `CROSS JOIN main.nodes d ON d.collection = ${literal(collection)} AND d.id = p.id`,
  values: (path, type) => ({
    from: `json_each(x.doc, ${pathOf(path)}) v`,
    value: "v.value",
    when: `v.type ${KINDS[type]}`,
  }),
  // Each value's rows are found by a query of their own, by their number.
  each: (values, _type, columns, table, top, bind) =>
    `SELECT DISTINCT ${columns.map((c) => `e.${c}`).join(", ")} FROM ${each(values, bind)} q ` +
    `CROSS JOIN ${table} e ON e.rowid IN (${top("e.rowid", "q.value")})`,
};

export function listsOf(
  db: {
    all(sql: string, params?: (string | number)[]): Record<string, unknown>[];
    run(sql: string, params?: (string | number)[]): unknown;
  },
) {
  /** Every index declared that holds a list; and each collection's scalars, for its `where`. */
  let declared: ListIndex[] = [];
  let scalars = new Map<string, Scalars>();
  /** Those whose entries are there and kept, by collection: what reads go through. */
  let kept = new Map<string, ListIndex[]>();
  /** Whether this owner has written documents since it opened: a new index's entries lack them. */
  let wrote = false;

  const mark = (name: string, epoch: number) =>
    db.run(
      `INSERT INTO ${table(KEPT)} (name, epoch) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET ` +
        `epoch = excluded.epoch`,
      [name, epoch],
    );

  /** The entries of an index's documents: one's (`id`, a parameter), or every one's. */
  const made = (index: ListIndex, id = "") =>
    entriesOf(
      index,
      `SELECT rowid AS n, id, doc FROM ${sql.documents(index.collection, "d")}${
        id && ` AND d.id = ${id}`
      }`,
      sql,
      scalars.get(index.collection)!,
    );
  const insert = (index: ListIndex, id?: string) =>
    `INSERT OR IGNORE INTO ${table(index.name)} (n, id, ${columns(index).join(", ")}) ` +
    made(index, id);

  /** Makes an index's entries anew, from its documents. */
  const fill = (index: ListIndex) => {
    db.run(`DELETE FROM ${table(index.name)}`);
    db.run(insert(index));
  };

  return {
    sql,
    /** A collection's indexes that hold a list, whose entries are kept. */
    of: (collection: string): ListIndex[] => kept.get(collection) ?? [],
    /** Makes the tables of these indexes where they're missing, and drops those of others. */
    declare(indexes: ListIndex[], types: Map<string, Scalars>) {
      declared = indexes;
      scalars = types;
      if (declared.length) {
        db.run(
          `CREATE TABLE IF NOT EXISTS ${table(KEPT)} (name TEXT PRIMARY KEY, epoch INTEGER NOT ` +
            `NULL) STRICT`,
        );
      }
      for (const index of declared) {
        const own = columns(index);
        db.run(
          `CREATE TABLE IF NOT EXISTS ${table(index.name)} (n INTEGER NOT NULL, id TEXT NOT NULL, ${
            own.map((k) => `${k} ANY`).join(", ")
          }, PRIMARY KEY (id, ${valueColumn(index)})) STRICT`,
        );
        db.run(
          `CREATE INDEX IF NOT EXISTS ${table(`${index.name}_by`)} ON ${index.name} (${
            own.join(", ")
          })`,
        );
      }
      const named = new Set(declared.length ? [KEPT, ...declared.map(({ name }) => name)] : []);
      for (
        const { name } of db.all(
          `SELECT name FROM main.sqlite_master WHERE type = 'table' AND name LIKE ` +
            `'${ENTRIES.replace("_", "\\_")}%' ESCAPE '\\'`,
        )
      ) {
        if (!named.has(String(name))) db.run(`DROP TABLE ${table(String(name))}`);
      }
    },
    /** A new owner: what it writes before its indexes are declared isn't kept. */
    opened() {
      wrote = false;
      kept = new Map();
    },
    /**
     * Makes the entries where they may not be as the documents are, and has
     * them kept from here on. They're right when the owner before this one
     * kept them, and this one wrote nothing since.
     */
    settle(owner: number) {
      const before = new Set([...kept.values()].flat().map(({ name }) => name));
      const marks = new Map(
        declared.length
          ? db.all(`SELECT name, epoch FROM ${table(KEPT)}`)
            .map((row) => [String(row.name), Number(row.epoch)])
          : [],
      );
      for (const index of declared) {
        if (before.has(index.name)) continue;
        if (wrote || ![owner, owner - 1].includes(marks.get(index.name) || NaN)) {
          // Cut short, it's started again.
          mark(index.name, 0);
          fill(index);
        }
        if (marks.get(index.name) !== owner || wrote) mark(index.name, owner);
      }
      kept = new Map();
      for (const index of declared) {
        kept.set(index.collection, [...kept.get(index.collection) ?? [], index]);
      }
    },
    /** Keeps the entries of a document just written, or `gone`. Whatever writes one asks. */
    keep(collection: string, id: string, { fresh = false } = {}) {
      wrote = true;
      for (const index of kept.get(collection) ?? []) {
        if (!fresh) {
          db.run(
            `DELETE FROM ${table(index.name)} AS e WHERE e.id = ?1 AND NOT EXISTS (SELECT 1 FROM ` +
              `(${made(index, "?1")}) x WHERE ${
                columns(index).map((k) => `x.${k} IS e.${k}`).join(" AND ")
              })`,
            [id],
          );
        }
        db.run(insert(index, "?1"), [id]);
      }
    },
    /** A whole collection is gone. */
    clear(collection: string) {
      wrote = true;
      for (const { name } of kept.get(collection) ?? []) db.run(`DELETE FROM ${table(name)}`);
    },
    /** Maintenance SQL wrote, and nothing says what: every entry is made anew, in its transaction. */
    remake() {
      wrote = true;
      for (const index of [...kept.values()].flat()) fill(index);
    },
  };
}
