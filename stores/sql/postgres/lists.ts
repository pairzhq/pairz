/**
 * Indexes that hold a list, in PostgreSQL (see ../shared/lists.ts): their
 * tables, made once in a schema, shared by its tenants as its indexes are,
 * and a tenant's own entries in them, made and kept by its owner.
 *
 * Each statement that writes documents of a collection with such an index
 * writes their entries too (`keep`), as more of its CTEs: no round trip of
 * their own, and no statement where there's no such index. An entry is
 * written only when it changes, so an update of anything else costs them a
 * look, not a write.
 *
 * Nobody but the owner writes a tenant's documents, so its entries are made (`settle`) as it
 * starts, a page of documents at a time, with nothing to hold up and nothing to miss.
 * From then on they're kept, and reads go through them (`kept`).
 */
import {
  columns,
  ENTRIES,
  entriesOf,
  KEPT,
  type ListIndex,
  type Lists,
  valueColumn,
} from "../shared/lists.ts";
import type { ScalarType } from "../../../runtime/store.ts";
import type { Bind, Scalars } from "../shared/filter.ts";
import { held, postgres } from "./dialect.ts";
import { constant, ident, type Row, type Session } from "./layout.ts";

/** Documents whose entries a statement makes, at most, of those there before their index. */
const PAGE = 5_000;

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const TYPES = { string: 'text COLLATE "C"', number: "numeric", boolean: "boolean" };
const ARRAYS = { string: "text", number: "numeric", boolean: "boolean" };
const CASTS = { string: 'COLLATE "C"', number: "::numeric", boolean: "::boolean" };

/** The tables of a schema's list indexes, tenants' entries in them and up to when they're kept. */
export const entryTables = async (db: Session, schema: string): Promise<string[]> => {
  const { rows } = await db.query(
    `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace ` +
      `WHERE n.nspname = $1 AND c.relkind = 'r' AND c.relname LIKE ${
        literal(ENTRIES.replace("_", "\\_") + "%")
      }`,
    [schema],
  );
  return rows.map((row) => String(row.name));
};

/** Makes an index's table, and what its entries are found and read in order by. */
const made = (schema: string, index: ListIndex) => {
  const table = `${ident(schema)}.${index.name}`;
  const own = index.fields.map(({ type }, i) => `k${i} ${TYPES[type]}`).join(", ");
  return [
    `CREATE TABLE ${table} (tenant text NOT NULL, n bigint NOT NULL, id text NOT NULL, ${own}, ` +
    `PRIMARY KEY (tenant, n, ${valueColumn(index)}))`,
    `CREATE INDEX ${index.name}_by ON ${table} (tenant, ${
      columns(index).map((k) => `${k} NULLS FIRST`).join(", ")
    })`,
  ];
};

export function listsOf(at: {
  schema: string;
  tenant: string;
  /** A statement of the store's own, counted and traced. */
  run(db: Session, sql: string, params?: unknown[]): Promise<Row[]>;
  /** Work in a transaction only the owner of this epoch commits. */
  fencedly(owner: number, work: (tx: Session) => Promise<unknown>): Promise<unknown>;
  writer: {
    query: Session["query"];
    transaction: (work: (tx: Session) => Promise<void>) => unknown;
  };
}) {
  const { schema, run, writer } = at;
  const T = constant(at.tenant);
  const t = (table: string) => `${ident(schema)}.${table}`;
  const documents = (collection: string, as: string) =>
    `${t("nodes")} ${as} WHERE ${as}.tenant = ${T} AND ${as}.collection = ${literal(collection)}`;
  const array = (values: unknown[], type: ScalarType) => (bind: Bind) =>
    `${bind(values.map(String))}::${ARRAYS[type]}[]`;
  const sql: Lists = {
    dialect: {
      ...postgres,
      // An array, not rows: the planner then looks the entries up by each value, and never goes
      // through them all for a few.
      oneOf: (expression, type, values, bind) =>
        `${expression} = ANY (${array(values, type)(bind)})`,
    },
    scope: `tenant = ${T} AND `,
    table: t,
    documents,
    // Said so that the planner looks each up by the key. It knows little of how many documents a
    // collection or a tenant has: joined plainly, it may go through them all, or through the
    // entries again for each.
    found: (select) => `id = ANY (ARRAY (${select}))`,
    join: (collection) =>
      `CROSS JOIN LATERAL (SELECT doc FROM ${
        documents(collection, "d")
      } AND d.id = p.id OFFSET 0) d`,
    values(path, type) {
      const of = held(path);
      return {
        from: `LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(${of}) = 'array' THEN ${of} ` +
          `ELSE jsonb_build_array(${of}) END) v(e)`,
        value: `((v.e #>> '{}')${type === "string" ? " " : ""}${CASTS[type]})`,
        when: `jsonb_typeof(v.e) = '${type}'`,
      };
    },
    each: (values, type, columns, _table, top, bind) =>
      `SELECT DISTINCT ${columns.map((c) => `e.${c}`).join(", ")} FROM ` +
      `unnest(${array(values, type)(bind)}) q(v) CROSS JOIN LATERAL (${
        top(columns.join(", "), "q.v")
      }) e`,
  };
  /** Every index declared that holds a list; and each collection's scalars, for its `where`. */
  let declared: ListIndex[] = [];
  let scalars = new Map<string, Scalars>();
  /** Those whose entries are there and kept, by collection: what reads go through. */
  let kept = new Map<string, ListIndex[]>();
  /** Whether this owner has written documents since it opened: a new index's entries lack them. */
  let wrote = false;

  const marking = (names: string[], epoch: number, db: Session) =>
    run(
      db,
      `INSERT INTO ${t(KEPT)} (tenant, name, epoch) SELECT ${T}, name, $2::bigint FROM ` +
        `unnest($1::text[]) name ON CONFLICT (tenant, name) DO UPDATE SET epoch = excluded.epoch`,
      [names, epoch],
    );

  /**
   * Makes the entries of this tenant's next documents, by id after `after`:
   * answers the last one's id, or nothing when there are no more.
   */
  const put = async (tx: Session, index: ListIndex, after = ""): Promise<string | undefined> => {
    const entries = entriesOf(
      index,
      "SELECT n, id, doc FROM page",
      sql,
      scalars.get(index.collection)!,
    );
    const [row] = await run(
      tx,
      `WITH page AS MATERIALIZED (SELECT n, id, doc FROM ${t("nodes")} WHERE tenant = ${T} AND ` +
        `collection = ${
          literal(index.collection)
        } AND id > $1 ORDER BY id LIMIT ${PAGE}), put AS ` +
        `(INSERT INTO ${t(index.name)} (tenant, n, id, ${columns(index).join(", ")}) SELECT ` +
        `${T}, e.* FROM (${entries}) e ON CONFLICT DO NOTHING) SELECT count(*)::int AS n, ` +
        `(SELECT id FROM page ORDER BY id DESC LIMIT 1) AS last FROM page`,
      [after],
    );
    return Number(row.n) === PAGE ? String(row.last) : undefined;
  };

  /**
   * Makes this tenant's entries where they may not be as its documents are,
   * and has them kept from here on. Alone: nothing else of the tenant's is
   * written meanwhile. They're right when the owner before this one kept
   * them, and this one wrote nothing since.
   */
  const settle = async (owner: number) => {
    const before = new Set([...kept.values()].flat().map(({ name }) => name));
    const added = declared.filter(({ name }) => !before.has(name));
    if (added.length) {
      const marks = new Map(
        (await run(writer, `SELECT name, epoch FROM ${t(KEPT)} WHERE tenant = ${T}`))
          .map((row) => [String(row.name), Number(row.epoch)]),
      );
      const right = ({ name }: ListIndex) =>
        !wrote && [owner, owner - 1].includes(marks.get(name) || NaN);
      const long: [ListIndex, string][] = [];
      await at.fencedly(owner, async (tx) => {
        for (const index of added.filter((index) => !right(index))) {
          // One never kept has no entries.
          if (marks.has(index.name)) {
            await run(tx, `DELETE FROM ${t(index.name)} WHERE tenant = ${T}`);
          }
          const last = await put(tx, index);
          if (last !== undefined) long.push([index, last]);
        }
        const more = new Set(long.map(([{ name }]) => name));
        const names = added.map(({ name }) => name);
        // Cut short, one is started again.
        if (more.size) await marking([...more], 0, tx);
        await marking(names.filter((name) => !more.has(name)), owner, tx);
      });
      for (const [index, last] of long) {
        // The planner knows nothing of a table until it's counted.
        await run(writer, `ANALYZE ${t(index.name)}`);
        for (let after: string | undefined = last; after !== undefined;) {
          await at.fencedly(owner, async (tx) => {
            after = await put(tx, index, after);
            if (after === undefined) await marking([index.name], owner, tx);
          });
        }
      }
    }
    kept = new Map();
    for (const index of declared) {
      kept.set(index.collection, [...kept.get(index.collection) ?? [], index]);
    }
  };

  return {
    sql,
    /** A collection's indexes that hold a list, whose entries are kept. */
    of: (collection: string) => kept.get(collection) ?? [],
    /** Documents were written by what keeps no entries of them (maintenance SQL). */
    wrote() {
      wrote = true;
    },
    /** A new owner: what it writes before its indexes are declared isn't kept. */
    opened() {
      wrote = false;
      kept = new Map();
    },
    /** Makes the tables of these indexes where they're missing. */
    async declare(indexes: ListIndex[], types: Map<string, Scalars>) {
      declared = indexes;
      scalars = types;
      if (!declared.length) return;
      const missing = async (db: Session) => {
        const there = new Set(await entryTables(db, schema));
        return {
          kept: !there.has(KEPT),
          indexes: declared.filter(({ name }) => !there.has(name)),
        };
      };
      const first = await missing(writer);
      if (!first.kept && !first.indexes.length) return;
      await writer.transaction(async (tx) => {
        // One process at a time, as the layout is made; the others then find them there.
        await run(tx, "SELECT pg_advisory_xact_lock(hashtext($1))", [`runtime:${schema}`]);
        const now = await missing(tx);
        if (now.kept) {
          await run(
            tx,
            `CREATE TABLE ${t(KEPT)} (tenant text NOT NULL, name text NOT NULL, epoch bigint ` +
              `NOT NULL, PRIMARY KEY (tenant, name))`,
          );
        }
        for (const index of now.indexes) for (const one of made(schema, index)) await run(tx, one);
      });
    },
    /** Whether a table is one of a declared index, or says up to when they're kept. */
    named: (table: string) =>
      table === KEPT ? declared.length > 0 : declared.some(({ name }) => name === table),
    settle,
    /**
     * Runs work that may write documents without their entries (maintenance
     * SQL), alone. If it did, they're made anew after it. Reads go by the documents
     * themselves meanwhile.
     */
    async apart<R>(owner: number, work: () => Promise<R>): Promise<R> {
      const names = [...kept.values()].flat().map(({ name }) => name);
      if (!names.length) return await work();
      await at.fencedly(owner, (tx) => marking(names, 0, tx));
      kept = new Map();
      const before = wrote;
      wrote = false;
      try {
        return await work();
      } finally {
        if (!wrote) await at.fencedly(owner, (tx) => marking(names, owner, tx));
        await settle(owner);
        wrote ||= before;
      }
    },
    /**
     * CTEs that keep the entries of the documents `touched` yields (`n, id,
     * doc`: no `doc`, and it's gone), for the statement that writes them.
     * None, where the collection has no such index. `fresh`: it only inserts
     * them. `as` tells several apart in a statement. Every one that writes
     * documents asks.
     */
    keep(
      collection: string,
      touched: string,
      { fresh = false, as = "" }: { fresh?: boolean; as?: string } = {},
    ): string[] {
      wrote = true;
      return (kept.get(collection) ?? []).flatMap((index) => {
        const name = `${index.name}${as}`;
        const table = t(index.name);
        const all = ["n", "id", ...columns(index)].join(", ");
        const value = valueColumn(index);
        const entries = entriesOf(index, touched, sql, scalars.get(collection)!);
        const put = (from: string) =>
          `${name}_on AS (INSERT INTO ${table} (tenant, ${all}) SELECT ${T}, x.* FROM (${from}) x ` +
          `ON CONFLICT (tenant, n, ${value}) DO `;
        if (fresh) return [`${put(entries)}NOTHING)`];
        return [
          `${name}_was AS (SELECT ${all} FROM ${table} WHERE tenant = ${T} AND n = ANY (ARRAY ` +
          `(SELECT n FROM (${touched}) x)))`,
          `${name}_now AS (${entries})`,
          `${name}_off AS (DELETE FROM ${table} e USING (SELECT n, ${value} FROM ${name}_was EXCEPT ` +
          `SELECT n, ${value} FROM ${name}_now) x WHERE e.tenant = ${T} AND e.n = x.n AND ` +
          `e.${value} = x.${value})`,
          `${
            put(`SELECT ${all} FROM ${name}_now EXCEPT SELECT ${all} FROM ${name}_was`)
          }UPDATE SET ${["id", ...columns(index)].map((c) => `${c} = excluded.${c}`).join(", ")})`,
        ];
      });
    },
  };
}
