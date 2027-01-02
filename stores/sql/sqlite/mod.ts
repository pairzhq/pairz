/**
 * SQLite storage adapter, on the runtime's built-in SQLite: `node:sqlite` on
 * Node and Deno, `bun:sqlite` on Bun, or any database with the same small API
 * (`open`), such as a Durable Object's. The five things persist in five tables: `events`, `nodes`
 * (documents as JSON), `edges`, `vectors` and `blobs`, plus `meta` for the
 * fencing epoch. MongoDB filters and sorts become SQL over the JSON
 * (`../shared/filter.ts` with `dialect.ts`); updates read the matching
 * documents, apply the operators with the reference semantics and write them
 * back, inside the same transaction.
 *
 * The owner writes through one connection and reads committed state through a
 * second one. WAL mode lets any SQLite client read the file while it runs, and
 * each collection is also a SQL view (`SELECT * FROM message`). The store
 * names its own tables in `main`, so nothing temporary stands in for them.
 * Maintenance SQL (`inspect`, a transaction's `execute`) runs one statement
 * as it is: a read apart, in a process of its own on a read-only connection
 * (apart.ts), a write in a maintenance transaction on the writer.
 *
 * `$regex` calls the reference's matcher, a function each connection has
 * (`node:sqlite` registers it). A database that can't have one (`bun:sqlite`,
 * one opened another way) reads with the rest of the filter in SQL, sorted
 * there, and matches the whole filter in JavaScript before it pages.
 */
type SQLInputValue = null | number | bigint | string | Uint8Array;

/** What the store uses of a SQLite database: `node:sqlite`'s `DatabaseSync` and Bun's `Database` both fit. */
export type SqliteDatabase = {
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatement;
  close(): void;
  /** Registers a SQL function (`node:sqlite` has it): `$regex` is matched in SQL with it. */
  function?(
    name: string,
    options: { deterministic?: boolean; directOnly?: boolean },
    fn: (...args: SQLInputValue[]) => SQLInputValue,
  ): unknown;
  /** Whether a transaction is open (`node:sqlite` calls it `isTransaction`, Bun `inTransaction`). */
  readonly isTransaction?: boolean;
  readonly inTransaction?: boolean;
  /**
   * Its own transaction, for a database that refuses BEGIN, COMMIT and SAVEPOINT (a Durable
   * Object's SQL, `storage.transaction`): it runs `work`, and commits what it wrote, or rolls it
   * back when it throws. Without it, the store runs BEGIN IMMEDIATE … COMMIT itself. (Not
   * `transaction`: `bun:sqlite`'s is another thing, which wraps a function and runs nothing.)
   */
  withTransaction?<T>(work: () => Promise<T>): Promise<T>;
};

export type SqliteStatement = {
  all(...params: SQLInputValue[]): unknown[];
  get(...params: SQLInputValue[]): unknown;
  run(...params: SQLInputValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
};

// Not literal, so no checker or bundler tries to resolve the one this runtime lacks.
const BUN_SQLITE = "bun:sqlite";
const NODE_SQLITE = "node:sqlite";

/**
 * The oldest Deno whose `node:sqlite` the store runs on. Deno 2.5's lacks
 * numbered parameters (`?1`: "column index out of range"), SQLite's error
 * codes and `isTransaction`.
 */
const DENO = [2, 9];

/** The runtime's own SQLite: Bun's, else `node:sqlite` (Node, Deno). */
async function builtin(path: string): Promise<SqliteDatabase> {
  if ("Bun" in globalThis) {
    const { Database } = await import(BUN_SQLITE);
    return new Database(path, { create: true });
  }
  const deno = (globalThis as { Deno?: { version?: { deno?: string } } }).Deno?.version?.deno;
  const [major, minor] = (deno ?? "").split(".").map(Number);
  if (deno && (major < DENO[0] || (major === DENO[0] && minor < DENO[1]))) {
    throw new Error(
      `The SQLite store needs Deno ${DENO.join(".")} or later, and this is Deno ${deno}: ` +
        "its node:sqlite lacks what the store uses (numbered parameters, SQLite's error " +
        "codes). Upgrade Deno (`deno upgrade`), or use another store.",
    );
  }
  const { DatabaseSync } = await import(NODE_SQLITE);
  return new DatabaseSync(path);
}
import type { JSONSchema } from "../../../runtime/define.ts";
import { forbidden, invalid } from "../../../runtime/errors.ts";
import { applyUpdate, check, matches, seedOf, sortAndPage } from "../../../runtime/mongo.ts";
import { pattern } from "../../../runtime/pattern.ts";
import { aggregate as grouping } from "../../../runtime/aggregate.ts";
import { checkBlobId } from "../../../runtime/blobs.ts";
import { reachOf, stamped, USAGE } from "../../../runtime/usage-rows.ts";
import {
  type Actor,
  type Blob,
  type Change,
  cosine,
  type Doc,
  type Edge,
  type Emitted,
  type Event,
  fenced,
  type Filter,
  type FindOptions,
  type IndexSpec,
  type Inspected,
  type Reader,
  type Store,
  type Transaction,
} from "../../../runtime/store.ts";
import {
  asksPattern,
  type Bind,
  page,
  partial,
  type Scalars,
  scalarsOf,
  where,
  withoutPatterns,
} from "../shared/filter.ts";
import { each, PATTERN_FUNCTION, scalar, sqlite, sqliteAggregates } from "./dialect.ts";
import { among, ENTRIES, type ListIndex, pageOf } from "../shared/lists.ts";
import { listRead } from "../../../runtime/lists.ts";
import { listsOf } from "./lists.ts";
import { grouped } from "../shared/aggregate.ts";
import { statement as checked } from "../shared/statement.ts";
import { asksOwn, USAGE_SCALARS, usageDoc } from "../shared/usage.ts";
import { readApart } from "./apart.ts";
import { upTo } from "../shared/rows.ts";
import { connections } from "../shared/capped.ts";

/**
 * The events whose payloads the retention sweep may drop (`Transaction.dropPayloads`): calls'
 * starts and completions not dropped yet. The index on them and the sweep's statement say it
 * alike, as SQLite needs to use it.
 */
const PAYLOADS =
  "type IN ('action.started', 'action.completed') AND json_extract(data, '$.dropped') IS NULL";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS main.meta (key TEXT PRIMARY KEY, value ANY) STRICT;
  CREATE TABLE IF NOT EXISTS main.events (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    cause TEXT,
    at TEXT NOT NULL,
    actor TEXT,
    usage TEXT
  ) STRICT;
  CREATE INDEX IF NOT EXISTS main.events_cause ON events (cause);
  CREATE TABLE IF NOT EXISTS main.nodes (
    collection TEXT NOT NULL,
    id TEXT NOT NULL,
    doc TEXT NOT NULL,
    PRIMARY KEY (collection, id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS main.edges (
    "from" TEXT NOT NULL,
    type TEXT NOT NULL,
    "to" TEXT NOT NULL,
    data TEXT,
    PRIMARY KEY ("from", type, "to")
  ) STRICT;
  CREATE INDEX IF NOT EXISTS main.edges_to ON edges ("to", type);
  CREATE TABLE IF NOT EXISTS main.vectors (
    collection TEXT NOT NULL,
    node TEXT NOT NULL,
    field TEXT NOT NULL,
    embedding TEXT NOT NULL,
    PRIMARY KEY (collection, node, field)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS main.blobs (
    id TEXT PRIMARY KEY,
    data BLOB NOT NULL,
    type TEXT
  ) STRICT;
`;

/** What events' usage is read by: their time and their first entry's, for those that have any. */
const FIRST_USE = "json_extract(usage, '$[0].at')";
const INDEX_USAGE = "CREATE INDEX IF NOT EXISTS main.events_usage ON events " +
  `(at, ${FIRST_USE}) WHERE usage IS NOT NULL`;

const TABLES = new Set(["meta", "events", "nodes", "edges", "vectors", "blobs"]);

/** The retention sweep's index (`Store.indexPayloads`): made only for a log someone sweeps. */
const INDEX_PAYLOADS = "CREATE INDEX IF NOT EXISTS main.events_action ON events " +
  `(json_extract(data, '$.action'), at) WHERE ${PAYLOADS}`;

/**
 * Drops the payloads of calls past their time (`Transaction.dropPayloads`):
 * ?1 the Actions, as a JSON list; ?2 the time; ?3 how many at most. It finds
 * them by `events_action`, and answers, for each, its call when its result
 * was kept whole apart.
 */
const DROP = "UPDATE main.events SET data = json_set(json_remove(data, CASE type WHEN " +
  "'action.started' THEN '$.input' ELSE '$.result' END), '$.dropped', json('true')) WHERE seq IN " +
  `(SELECT seq FROM main.events WHERE ${PAYLOADS} AND json_extract(data, '$.action') IN (SELECT ` +
  "value FROM json_each(?1)) AND at < ?2 LIMIT ?3) RETURNING CASE WHEN type = 'action.completed' " +
  "AND json_extract(data, '$.private') = 1 THEN cause END AS private";

/** Events a page of the actors' migration looks at. */
const PAGE = 500;

/** The meta key holding the last event the actors' migration looked at (`Store.migrateActors`). */
const MARK = "migration:actors:seq";

/**
 * Whether the actor at `path` in the JSON column `column` may be of before
 * actors kept their facts (see `Store.migrateActors`): it came via someone
 * and says no `behalf`, or works for someone who came via another, or for
 * one who works for someone. `rewrite` says which are.
 */
const stale = (column: string, path: string) =>
  `((json_type(${column}, '${path}.via') IS NOT NULL AND json_type(${column}, ` +
  `'${path}.behalf') IS NULL) OR json_type(${column}, '${path}.for.via') IS NOT NULL OR ` +
  `json_type(${column}, '${path}.for.for') IS NOT NULL)`;

type Row = Record<string, SQLInputValue>;

const duplicateKey = (collection: string, id: string) =>
  Object.assign(new Error(`Duplicate _id "${id}" in "${collection}"`), { code: "duplicate_key" });

/** Numbered parameters (?1, ?2, …), so they may appear in the SQL in any order. */
const binder = () => {
  const params: SQLInputValue[] = [];
  const bind: Bind = (value) => `?${params.push(value as SQLInputValue)}`;
  return { bind, params };
};

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** A JSON value as SQLite binds it: booleans as 1 and 0, objects and arrays as JSON text. */
const bindable = (value: unknown): SQLInputValue =>
  value === undefined || value === null
    ? null
    : typeof value === "boolean"
    ? Number(value)
    : typeof value === "object" && !(value instanceof Uint8Array)
    ? JSON.stringify(value)
    : value as SQLInputValue;

/** SQLite's refusal of maintenance SQL, said so: `read_only` (a write in a read), else `sql`. */
const refused = (error: unknown) => {
  const { errcode, errno, errstr } = error as { errcode?: number; errno?: number; errstr?: string };
  const number = errcode ?? errno;
  if (typeof number !== "number") return error;
  const message = error instanceof Error ? error.message : String(errstr ?? error);
  // SQLITE_READONLY is 8, with extended codes in its upper bits.
  return Object.assign(new Error(message), {
    code: (number & 0xff) === 8 ? "read_only" : "sql",
    state: number,
  });
};

/** Statements SQLite can hold in a subquery, so a read stops at its limit there. */
const QUERIES = new Set(["SELECT", "VALUES", "WITH"]);

/** Pragmas a read may ask with an argument: they only say something about it. */
const ABOUT = new Set([
  "table_info",
  "table_xinfo",
  "table_list",
  "index_list",
  "index_info",
  "index_xinfo",
  "foreign_key_list",
  "foreign_key_check",
  "integrity_check",
  "quick_check",
]);

/** Pragmas a read may ask without one: what they say is all they do, asked so. */
const SAYING = new Set([
  ...ABOUT,
  "application_id",
  "auto_vacuum",
  "busy_timeout",
  "cache_size",
  "collation_list",
  "compile_options",
  "data_version",
  "database_list",
  "encoding",
  "foreign_keys",
  "freelist_count",
  "function_list",
  "journal_mode",
  "module_list",
  "page_count",
  "page_size",
  "pragma_list",
  "query_only",
  "schema_version",
  "synchronous",
  "user_version",
]);

/**
 * Whether a pragma only reads, on a connection other work shares: comments
 * set aside, `PRAGMA name` from `SAYING` or `PRAGMA name(argument)` from
 * `ABOUT`, and nothing else (no `=`, no other pragma).
 */
const reading = (text: string) => {
  const bare = text.replace(/--[^\n]*(\n|$)|\/\*[\s\S]*?\*\//g, " ");
  const found =
    /^\s*PRAGMA\s+(?:(?:main|"main")\s*\.\s*)?"?(\w+)"?\s*(\(\s*("?)[\w.]+\3\s*\))?\s*;?\s*$/i
      .exec(bare);
  if (!found) return false;
  const name = found[1].toLowerCase();
  return found[2] ? ABOUT.has(name) : SAYING.has(name);
};
export async function sqliteStore(options: {
  path: string;
  /**
   * Each connection's page cache, in KiB (2048, SQLite's own size), and how
   * much of the file reads may map into memory, in MiB (none). Two
   * connections are open, so the cache counts twice, and mapped pages count
   * in the process's RSS once read: small, for containers. A large file on a
   * machine with memory to spare reads faster with more (`cacheKiB: 65_536,
   * mmapMiB: 256`, the sizes before 1.0.0-rc.47).
   */
  cacheKiB?: number;
  mmapMiB?: number;
  /** Opens a connection (two are opened: one writes, one reads). Default: the runtime's own SQLite. */
  open?: (path: string) => SqliteDatabase | Promise<SqliteDatabase>;
  /** Maintenance reads at once, each a process of its own (2): past that, `busy`. */
  maintenance?: { connections?: number };
}): Promise<
  Store & {
    /** Exposes each collection as a SQL view of its schema's top-level fields. */
    describe(collections: Record<string, JSONSchema>): void;
    index(collections: Record<string, IndexSpec[]>): void;
    /** Runs one read-only statement, for inspection and maintenance. */
    inspect(
      sql: string,
      params?: unknown[],
      options?: { limit?: number; timeout?: number; bytes?: number },
    ): Promise<Inspected>;
  }
> {
  const connect = async () => {
    const db = await (options.open ?? builtin)(options.path);
    db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; " +
        `PRAGMA cache_size = -${options.cacheKiB ?? 2_048}; PRAGMA mmap_size = ${
          (options.mmapMiB ?? 0) * 1024 * 1024
        };`,
    );
    return db;
  };
  /**
   * Registers `$regex`'s function on a connection, if it can have one (as
   * `node:sqlite`'s `function`), and says whether it answers.
   */
  const matching = (db: SqliteDatabase) => {
    try {
      db.function?.(
        PATTERN_FUNCTION,
        { deterministic: true, directOnly: true },
        (text, source, flags) =>
          typeof text === "string" && pattern(source, flags ?? "").test(text) ? 1 : 0,
      );
      const asked = db.prepare(`SELECT ${PATTERN_FUNCTION}('a', 'a', '') AS found`).get();
      return (asked as { found?: unknown } | undefined)?.found === 1;
    } catch {
      return false;
    }
  };
  const writer = await connect();
  /**
   * Why reads stay on the reading connection, when they do: the database is
   * opened another way, is in this process alone, or no process of this
   * runtime starts here. Said once (a warning), and on every such answer.
   */
  let inline: string | false = options.open ? "the database is opened another way (open)" : false;
  /** Maintenance reads apart at once, at most so many. */
  const capped = connections(options.maintenance?.connections ?? 2);
  /** A database in this process alone: nothing else can open it to read it apart. */
  const memory = options.path === ":memory:" || options.path === "" ||
    options.path.startsWith("file::memory:") || /[?&]mode=memory\b/.test(options.path);
  if (!inline && memory) inline = "the database is in this process alone (:memory:)";
  let warned = false;
  // Vectors were once keyed by id alone, before any were written: start them over.
  const shape = writer.prepare("PRAGMA main.table_info(vectors)").all() as { name: string }[];
  if (shape.length && !shape.some((column) => column.name === "field")) {
    writer.exec("DROP TABLE main.vectors");
  }
  writer.exec(SCHEMA);
  // Events record who did them, and what they used, since those came in: older logs gain the
  // columns.
  const logged = writer.prepare("PRAGMA main.table_info(events)").all() as { name: string }[];
  for (const added of ["actor", "usage"]) {
    if (!logged.some((column) => column.name === added)) {
      writer.exec(`ALTER TABLE main.events ADD COLUMN ${added} TEXT`);
    }
  }
  writer.exec(INDEX_USAGE);
  writer.exec("INSERT OR IGNORE INTO main.meta (key, value) VALUES ('epoch', 0)");
  // The planner prefers the primary key (collection, id) to a collection's
  // own indexes unless statistics say how many rows a collection holds and
  // how its indexes divide them. They're gathered when missing, and again
  // each time the table about doubles (one pass per index: ~0.15 s for 200k rows).
  const counting = writer.prepare("SELECT total_changes() AS n");
  const changes = () => Number((counting.get() as { n: number }).n);
  const primary = String(
    (writer.prepare(
      "SELECT name FROM main.sqlite_master WHERE type = 'index' AND tbl_name = 'nodes' " +
        "AND name LIKE 'sqlite_autoindex_nodes_%'",
    ).get() as Row).name,
  );
  const counted = () => {
    if (!writer.prepare("SELECT 1 FROM main.sqlite_master WHERE name = 'sqlite_stat1'").get()) {
      return;
    }
    const row = writer.prepare("SELECT stat FROM main.sqlite_stat1 WHERE idx = ?").get(primary) as
      | Row
      | undefined;
    return row ? Number(String(row.stat).split(" ")[0]) : undefined;
  };
  let due = 0;
  /** The reading connection loads the new statistics (it keeps what it loaded first). */
  let reload = () => {};
  const analyze = () => {
    writer.exec("ANALYZE main.nodes");
    due = changes() + Math.max(1_000, counted() ?? 0);
    reload();
  };
  const known = counted();
  if (known === undefined) analyze();
  else due = changes() + Math.max(1_000, known);
  const committed = await connect();
  reload = () => committed.exec("ANALYZE sqlite_schema");
  /** Whether both connections match `$regex` in SQL; else reads match patterns in JavaScript. */
  const patterns = matching(writer) && matching(committed);
  /**
   * Whether a filter's patterns are matched here, after SQL reads with the
   * rest of it: checked first, so what's refused is, whatever SQL finds.
   */
  const apart = (filter: Filter) => !patterns && asksPattern(filter) && (check(filter), true);
  let statements = 0;
  let queue = Promise.resolve();

  const prepared = new WeakMap<SqliteDatabase, Map<string, SqliteStatement>>();
  const statement = (db: SqliteDatabase, sql: string) => {
    if (!prepared.has(db)) prepared.set(db, new Map());
    const cache = prepared.get(db)!;
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    statements++;
    return cache.get(sql)!;
  };
  const all = (db: SqliteDatabase, sql: string, params: SQLInputValue[] = []) =>
    statement(db, sql).all(...params) as Row[];
  const one = (db: SqliteDatabase, sql: string, params: SQLInputValue[] = []) =>
    statement(db, sql).get(...params) as Row | undefined;
  const run = (db: SqliteDatabase, sql: string, params: SQLInputValue[] = []) =>
    statement(db, sql).run(...params);

  const event = (row: Row): Event => ({
    seq: Number(row.seq),
    id: String(row.id),
    type: String(row.type),
    data: JSON.parse(String(row.data)),
    ...(row.cause === null ? {} : { cause: String(row.cause) }),
    ...(row.actor == null ? {} : { actor: JSON.parse(String(row.actor)) }),
    ...(row.usage == null ? {} : { usage: JSON.parse(String(row.usage)) }),
    at: String(row.at),
  });

  // Collections with declared indexes: their fields' types, for filters to use the indexes.
  // Such a collection is named literally in queries, as its partial indexes are.
  const scalars = new Map<string, Scalars>();
  /** Their indexes whose fields are all scalars: those SQLite keeps itself. */
  const plain = new Map<string, IndexSpec[]>();
  /** Those that hold a list, which the store keeps itself (lists.ts). */
  const lists = listsOf({
    all: (sql, params) => all(writer, sql, params),
    run: (sql, params) => run(writer, sql, params),
  });
  /** How a read goes through one of them, when one serves it best. */
  const through = (collection: string, filter?: Filter, sort?: FindOptions["sort"]) =>
    listRead(lists.of(collection), plain.get(collection) ?? [], filter, sort);
  /** A filter on a collection's documents, as a condition its indexes serve. */
  const served = (collection: string, filter: Filter, bind: Bind) => {
    const read = through(collection, filter);
    const types = scalars.get(collection);
    return read ? among(read, lists.sql, bind, types) : where(filter, sqlite, bind, types);
  };
  const named = (collection: string, bind: Bind) =>
    scalars.has(collection) ? `'${collection.replaceAll("'", "''")}'` : bind(collection);
  /** An index's name: short, and the same for the same collection, fields and documents. */
  const indexName = (collection: string, fields: string[], some = "") => {
    let h = 2166136261;
    for (const c of [collection, ...fields, ...some ? [some] : []].join("\u0000")) {
      h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    }
    return `ix_${h.toString(36)}`;
  };

  /**
   * Where a collection's documents are read: FROM and what keeps to it, the
   * dialect and the indexed fields its filters are written with, the columns
   * a document is made of, and how. `own`: see ../shared/usage.ts.
   */
  const source = (collection: string, filter: Filter, bind: Bind, own = false) => {
    if (collection !== USAGE) {
      return {
        from: `main.nodes WHERE collection = ${named(collection, bind)}`,
        dialect: sqlite,
        scalars: scalars.get(collection),
        where: served(collection, filter, bind),
        columns: "doc",
        read: (row: Row) => JSON.parse(String(row.doc)) as Doc,
      };
    }
    const { events, since = "", until } = reachOf(filter);
    // Always from some time on: SQLite has no statistics of the log, and reads it whole rather
    // than by an index with nothing to look up in it.
    const reach = events
      ? `e.id IN ${each(events, bind)}`
      : `e.at >= ${bind(since)}${until === undefined ? "" : ` AND ${FIRST_USE} <= ${bind(until)}`}`;
    const id = "e.id || '#' || u.key";
    const doc = own ? `json_set(u.value, '$._id', ${id}, '$.event', e.id)` : "u.value";
    return {
      // The LIMIT keeps it a query of its own: each entry's JSON is written once, not each time
      // a condition or a total reads it.
      from: `(SELECT ${id} AS id, e.id AS event, e.seq AS seq, u.key AS i, ${doc} AS doc ` +
        `FROM main.events e CROSS JOIN json_each(e.usage) u WHERE e.usage IS NOT NULL AND ` +
        `${reach} LIMIT -1) WHERE TRUE`,
      dialect: { ...sqlite, natural: "seq, i" },
      scalars: USAGE_SCALARS,
      where: where(filter, sqlite, bind, USAGE_SCALARS),
      columns: "id, event, doc",
      read: (row: Row) => usageDoc(row.id, row.event, JSON.parse(String(row.doc))),
    };
  };

  const reader = (db: SqliteDatabase): Reader => {
    // Async, so a filter it can't translate rejects like any other failure.
    const find: Reader["find"] = async (collection, filter = {}, options = {}) => {
      const here = apart(filter);
      const { bind, params } = binder();
      const asked = here ? withoutPatterns(filter) : filter;
      const read = here || options.limit === undefined
        ? undefined
        : through(collection, filter, options.sort);
      if (read?.sorted) {
        const sql = pageOf(read, options, lists.sql, bind, scalars.get(collection));
        return await Promise.resolve(
          all(db, sql, params).map((row) => JSON.parse(String(row.doc)) as Doc),
        );
      }
      const at = source(collection, asked, bind, asksOwn(filter, options.sort));
      const sql = `SELECT ${at.columns} FROM ${at.from} AND ${at.where}` +
        page(here ? { sort: options.sort } : options, at.dialect, bind, at.scalars);
      const docs = await Promise.resolve(all(db, sql, params).map(at.read));
      // Sorted in SQL; matched and paged here.
      return here
        ? sortAndPage(docs.filter((doc) => matches(doc, filter)), {
          skip: options.skip,
          limit: options.limit,
        })
        : docs;
    };
    return {
      find,
      // Filtered in SQL, ranked here: SQLite has no vector index.
      async nearest(collection, field, vector, options = {}) {
        const filter = options.filter ?? {};
        const here = apart(filter);
        const { bind, params } = binder();
        const sql =
          `SELECT n.doc AS doc, v.embedding AS embedding FROM main.nodes n JOIN main.vectors v ` +
          `ON v.collection = n.collection AND v.node = n.id WHERE n.collection = ${
            named(collection, bind)
          } AND v.field = ${bind(field)} AND ${
            where(here ? withoutPatterns(filter) : filter, sqlite, bind, scalars.get(collection))
          } ` +
          `ORDER BY n.rowid`;
        const scored = (await Promise.resolve(all(db, sql, params))).flatMap((row) => {
          const embedding = JSON.parse(String(row.embedding)) as number[];
          const doc = JSON.parse(String(row.doc)) as Doc;
          return embedding.length === vector.length && (!here || matches(doc, filter))
            ? [{ ...doc, _score: cosine(embedding, vector) }]
            : [];
        });
        return scored.sort((a, b) => b._score - a._score).slice(0, options.limit ?? 10);
      },
      findOne: async (collection, filter, options) =>
        (await find(collection, filter, { ...options, limit: 1 }))[0] ?? null,
      async aggregate(collection, plan) {
        if (!plan.group) return await find(collection, plan.match, plan);
        if (apart(plan.match)) {
          return grouping(await find(collection, plan.match), { ...plan, match: {} });
        }
        const { bind, params } = binder();
        const query = grouped({ ...plan, group: plan.group }, sqlite, sqliteAggregates, bind);
        const at = source(collection, plan.match, bind, asksOwn(plan.match, plan.group));
        const sql = `SELECT ${query.select} FROM ${at.from} AND ` +
          `${at.where}${query.groupBy}`;
        return await Promise.resolve(query.read(all(db, sql, params)));
      },
      async count(collection, filter = {}) {
        if (apart(filter)) return (await find(collection, filter)).length;
        const { bind, params } = binder();
        const at = source(collection, filter, bind, asksOwn(filter));
        const sql = `SELECT count(*) AS n FROM ${at.from} AND ${at.where}`;
        return await Promise.resolve(Number(one(db, sql, params)?.n ?? 0));
      },
      edges(query) {
        const rows = all(
          db,
          `SELECT "from", type, "to", data FROM main.edges WHERE ` +
            `(?1 IS NULL OR "from" = ?1) AND (?2 IS NULL OR type = ?2) AND (?3 IS NULL OR "to" = ?3)`,
          [query.from ?? null, query.type ?? null, query.to ?? null],
        );
        return Promise.resolve(rows.map((row) => ({
          from: String(row.from),
          type: String(row.type),
          to: String(row.to),
          ...(row.data === null ? {} : { data: JSON.parse(String(row.data)) }),
        })));
      },
      async blob(id) {
        const row = one(db, "SELECT data, type FROM main.blobs WHERE id = ?", [checkBlobId(id)]);
        return row
          ? {
            id,
            data: row.data as Uint8Array,
            ...(row.type === null ? {} : { type: String(row.type) }),
          }
          : null;
      },
      events: (after, limit = 1000) =>
        Promise.resolve(
          all(db, "SELECT * FROM main.events WHERE seq > ? ORDER BY seq LIMIT ?", [after, limit])
            .map(event),
        ),
      related: (id, types) =>
        Promise.resolve(
          all(
            db,
            "SELECT * FROM main.events WHERE (id = ? OR cause = ?) AND type IN " +
              "(SELECT value FROM json_each(?)) ORDER BY seq",
            [id, id, JSON.stringify(types)],
          ).map(event),
        ),
    };
  };

  /** Appends events to the log, as they're committed. */
  const append = (emitted: Emitted[]): Event[] => {
    const now = new Date().toISOString();
    const events: Event[] = [];
    for (const { id = crypto.randomUUID(), ...event } of emitted) {
      const e = stamped({ ...event, id }, now);
      // An event id already in the log was committed by an earlier attempt.
      const inserted = run(
        writer,
        "INSERT OR IGNORE INTO main.events (id, type, data, cause, actor, usage, at) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          e.id,
          e.type,
          JSON.stringify(e.data),
          e.cause ?? null,
          e.actor ? JSON.stringify(e.actor) : null,
          e.usage ? JSON.stringify(e.usage) : null,
          e.at,
        ],
      );
      if (inserted.changes) events.push({ ...e, seq: Number(inserted.lastInsertRowid) });
    }
    return events;
  };

  const transaction = (
    emitted: Emitted[],
    maintenance: boolean,
  ): Transaction => {
    const read = reader(writer);
    /** Whether it went in: with `ifAbsent`, an existing `_id` is left as it is. */
    const insert = (collection: string, doc: Doc, ifAbsent = false) => {
      try {
        run(writer, "INSERT INTO main.nodes (collection, id, doc) VALUES (?, ?, ?)", [
          collection,
          doc._id,
          JSON.stringify(doc),
        ]);
      } catch (error) {
        if (!String(error).includes("UNIQUE")) throw error;
        if (ifAbsent) return false;
        throw duplicateKey(collection, doc._id);
      }
      lists.keep(collection, doc._id, { fresh: true });
      return true;
    };
    const write = (collection: string, doc: Doc) => {
      run(writer, "UPDATE main.nodes SET doc = ? WHERE collection = ? AND id = ?", [
        JSON.stringify(doc),
        collection,
        doc._id,
      ]);
      lists.keep(collection, doc._id);
    };
    return {
      ...read,
      insert(collection, docs, options = {}) {
        const fresh = docs.filter((doc) => insert(collection, doc, options.ifAbsent));
        return Promise.resolve({
          changes: fresh.map((doc) => ({ _id: doc._id, before: null, after: doc })),
        });
      },
      async update(collection, filter, update, options = {}) {
        const found = await read.find(collection, filter, options.many ? {} : { limit: 1 });
        const changes: Change[] = [];
        for (const doc of found) {
          const next = applyUpdate(doc, update);
          if (JSON.stringify(next) === JSON.stringify(doc)) continue;
          write(collection, next);
          changes.push({ _id: doc._id, before: doc, after: next });
        }
        if (found.length || !options.upsert) {
          return { matched: found.length, modified: changes.length, changes };
        }
        // Upsert: the filter's equality fields seed the new document.
        const seed = seedOf(filter);
        const created = applyUpdate(seed, update, true);
        insert(collection, created);
        return {
          matched: 0,
          modified: 0,
          upsertedId: seed._id,
          changes: [{ _id: seed._id, before: null, after: created }],
        };
      },
      async replace(collection, filter, doc, options = {}) {
        const current = await read.findOne(collection, filter);
        if (current) {
          const next = { ...doc, _id: current._id };
          if (JSON.stringify(next) === JSON.stringify(current)) return { matched: 1, changes: [] };
          write(collection, next);
          return { matched: 1, changes: [{ _id: current._id, before: current, after: next }] };
        }
        if (!options.upsert) return { matched: 0, changes: [] };
        const id = seedOf(filter)._id;
        const created = { ...doc, _id: id };
        insert(collection, created);
        return {
          matched: 0,
          upsertedId: id,
          changes: [{ _id: id, before: null, after: created }],
        };
      },
      async delete(collection, filter, options = {}) {
        const found = await read.find(collection, filter, options.many ? {} : { limit: 1 });
        for (const doc of found) {
          run(writer, "DELETE FROM main.nodes WHERE collection = ? AND id = ?", [
            collection,
            doc._id,
          ]);
          lists.keep(collection, doc._id);
        }
        return {
          deleted: found.length,
          changes: found.map((doc) => ({ _id: doc._id, before: doc, after: null })),
        };
      },
      rewrite(collection, docs) {
        for (const doc of docs) write(collection, doc);
        return Promise.resolve();
      },
      clear(collection) {
        run(writer, "DELETE FROM main.vectors WHERE collection = ?", [collection]);
        const gone = run(writer, "DELETE FROM main.nodes WHERE collection = ?", [collection]);
        lists.clear(collection);
        return Promise.resolve(Number(gone.changes));
      },
      link(edge: Edge) {
        run(
          writer,
          `INSERT OR REPLACE INTO main.edges ("from", type, "to", data) VALUES (?, ?, ?, ?)`,
          [
            edge.from,
            edge.type,
            edge.to,
            edge.data === undefined ? null : JSON.stringify(edge.data),
          ],
        );
        return Promise.resolve();
      },
      unlink(edge) {
        run(writer, `DELETE FROM main.edges WHERE "from" = ? AND type = ? AND "to" = ?`, [
          edge.from,
          edge.type,
          edge.to,
        ]);
        return Promise.resolve();
      },
      async putBlob(value: Blob) {
        // Content-addressed: an existing id already holds these bytes.
        run(writer, "INSERT OR IGNORE INTO main.blobs (id, data, type) VALUES (?, ?, ?)", [
          checkBlobId(value.id),
          value.data,
          value.type ?? null,
        ]);
      },
      putVector(value) {
        run(
          writer,
          "INSERT OR REPLACE INTO main.vectors (collection, node, field, embedding) VALUES (?1, ?2, ?3, ?4)",
          [value.collection, value.doc, value.field, JSON.stringify(value.embedding)],
        );
        return Promise.resolve();
      },
      deleteVectors(collection, docs, field) {
        if (!docs.length) return Promise.resolve();
        const { bind, params } = binder();
        run(
          writer,
          `DELETE FROM main.vectors WHERE collection = ${bind(collection)} AND node IN ${
            each(docs, bind)
          }${field ? ` AND field = ${bind(field)}` : ""}`,
          params,
        );
        return Promise.resolve();
      },
      emit(value) {
        emitted.push(value);
      },
      append: (events) => Promise.resolve(append(events)),
      dropPayloads({ actions, before, limit }) {
        const rows = all(writer, DROP, [JSON.stringify(actions), before, limit]);
        return Promise.resolve({
          dropped: rows.length,
          private: rows.flatMap((row) => row.private == null ? [] : [String(row.private)]),
        });
      },
      /**
       * Maintenance SQL, as it is, in a maintenance transaction (the writer
       * runs one at a time). Refused, and rolled back with its transaction,
       * when it leaves a temporary object (one would stand in for the
       * store's tables on this connection) or changes the store's own state
       * (`meta`: the fencing epoch, Processors' positions).
       */
      async execute(sql, params = []) {
        if (!maintenance) throw invalid("SQL runs only in a maintenance transaction.");
        const { text } = checked(sql, "sqlite", "write");
        const state = () =>
          JSON.stringify(all(writer, "SELECT key, value FROM main.meta ORDER BY key"));
        // The store makes no triggers: one on its tables is someone else's, and nothing runs.
        const triggers = () =>
          Number(
            one(writer, "SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'trigger'")?.n,
          );
        if (triggers()) {
          throw forbidden(
            "The store's tables have a trigger, which the store never makes: maintenance SQL " +
              "doesn't run.",
          );
        }
        const was = state();
        const before = changes();
        let rows: Row[];
        try {
          // Not among the prepared statements kept: each is its own.
          rows = await Promise.resolve(writer.prepare(text).all(...params.map(bindable)) as Row[]);
        } catch (error) {
          throw refused(error);
        }
        const changed = changes() - before;
        if (Number(one(writer, "SELECT count(*) AS n FROM temp.sqlite_master")?.n)) {
          throw forbidden(
            "The statement made a temporary object, which would stand in for the store's own " +
              "tables: it was rolled back.",
          );
        }
        if (triggers()) {
          throw forbidden(
            "The statement made a trigger, which would act on the store's own writes: it was " +
              "rolled back.",
          );
        }
        if (state() !== was) {
          throw forbidden(
            "The statement changed the store's own state (meta: its fencing epoch or " +
              "Processors' positions): it was rolled back.",
          );
        }
        if (changed) lists.remake();
        return { rows, changed };
      },
    };
  };

  // One writer at a time, like the owner itself.
  const serially = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.then(() => undefined, () => undefined);
    return next;
  };

  /** `work` in one transaction: the database's own when it brings one, else BEGIN IMMEDIATE's. */
  const atomically = async <T>(work: () => Promise<T>): Promise<T> => {
    if (writer.withTransaction) return await writer.withTransaction(work);
    writer.exec("BEGIN IMMEDIATE");
    try {
      const done = await work();
      writer.exec("COMMIT");
      return done;
    } catch (error) {
      if (writer.isTransaction ?? writer.inTransaction) writer.exec("ROLLBACK");
      throw error;
    }
  };

  /** The epoch this store opened at, once it's the owner's. */
  let owned: number | undefined;
  const epochNow = () =>
    Number(one(writer, "SELECT value FROM main.meta WHERE key = 'epoch'")?.value);
  /** Which store this is, in what a fenced owner logs. */
  const which = `sqlite ${options.path}`;

  return {
    ...reader(committed),
    open: () =>
      serially(() =>
        atomically(() => {
          run(writer, "UPDATE main.meta SET value = value + 1 WHERE key = 'epoch'");
          owned = epochNow();
          lists.opened();
          lists.settle(owned);
          return Promise.resolve({ epoch: owned });
        })
      ),
    positions: () =>
      Promise.resolve(Object.fromEntries(
        all(committed, "SELECT key, value FROM main.meta WHERE key LIKE 'position:%'").map((
          row,
        ) => [
          String(row.key).slice("position:".length),
          Number(row.value),
        ]),
      )),
    transaction: (owner, work, options = {}) =>
      serially(async () => {
        // The write lock is held from here to COMMIT, so the epoch can't move under us.
        const done = await atomically(async () => {
          if (epochNow() !== owner) throw fenced(which, epochNow());
          const emitted: Emitted[] = [];
          const result = await work(transaction(emitted, options.maintenance ?? false));
          const events = append(emitted);
          for (const [name, seq] of Object.entries(options.positions ?? {})) {
            run(
              writer,
              "INSERT INTO main.meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
              [
                `position:${name}`,
                seq,
              ],
            );
          }
          return { result, events };
        });
        if (changes() >= due) analyze();
        return done;
      }),
    migrateActors: (owner, rewrite) =>
      serially(async () => {
        // Where the last start left off: what an owner wrote since (one of before, rolled back
        // to, included) is all there is to look at.
        const mark = Number(
          one(writer, `SELECT value FROM main.meta WHERE key = '${MARK}'`)?.value ?? 0,
        );
        const top = Number(one(writer, "SELECT max(seq) AS top FROM main.events")?.top ?? 0);
        const marked = (seq: number) => {
          if (epochNow() !== owner) throw fenced(which, epochNow());
          run(
            writer,
            `INSERT INTO main.meta (key, value) VALUES ('${MARK}', ?) ` +
              "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            [seq],
          );
        };
        let changed = 0;
        for (let after = mark; after < top;) {
          // The events whose actor (or a failure's, for whom it was) is of before: their seqs
          // first, then each read whole on its own, so the largest are never held together.
          const page = all(
            writer,
            `SELECT seq FROM main.events WHERE seq > ? AND seq <= ? AND (${stale("actor", "$")} ` +
              `OR (type = 'processor.failed' AND ${stale("data", "$.actor")})) ORDER BY seq ` +
              `LIMIT ${PAGE}`,
            [after, top],
          ).map((row) => Number(row.seq));
          if (!page.length) break;
          changed += await atomically(() => {
            let n = 0;
            for (const seq of page) {
              const row = one(writer, "SELECT type, data, actor FROM main.events WHERE seq = ?", [
                seq,
              ])!;
              const actor = row.actor == null ? undefined : rewrite(JSON.parse(String(row.actor)));
              const data = JSON.parse(String(row.data)) as Record<string, unknown>;
              const of = row.type === "processor.failed" ? data.actor : undefined;
              const failed = of && typeof of === "object" ? rewrite(of as Actor) : undefined;
              if (!actor && !failed) continue;
              run(
                writer,
                "UPDATE main.events SET actor = coalesce(?, actor), data = coalesce(?, data) " +
                  "WHERE seq = ?",
                [
                  actor ? JSON.stringify(actor) : null,
                  failed ? JSON.stringify({ ...data, actor: failed }) : null,
                  seq,
                ],
              );
              n++;
            }
            marked(page.at(-1)!);
            return Promise.resolve(n);
          });
          if (page.length < PAGE) break;
          after = page.at(-1)!;
        }
        if (top > mark) {
          await atomically(() => {
            marked(top);
            return Promise.resolve();
          });
        }
        return changed;
      }),
    indexPayloads: () =>
      serially(() => {
        writer.exec(INDEX_PAYLOADS);
        return Promise.resolve();
      }),
    index(collections) {
      const wanted = new Set<string>();
      /** Those that hold a list, which the store keeps itself. */
      const holding: ListIndex[] = [];
      for (const [collection, specs] of Object.entries(collections)) {
        const types = scalarsOf(specs);
        scalars.set(collection, types);
        plain.set(collection, specs.filter((spec) => !spec.fields.some((field) => field.list)));
        for (const spec of specs) {
          const some = spec.where && partial(spec.where.filter, sqlite, types);
          const name = indexName(collection, spec.fields.map((f) => f.path), some);
          if (spec.fields.some((field) => field.list)) {
            holding.push({ ...spec, collection, name: name.replace("ix_", ENTRIES) });
            continue;
          }
          wanted.add(name);
          writer.exec(
            `CREATE INDEX IF NOT EXISTS main.${quote(name)} ON nodes ` +
              `(${spec.fields.map((f) => scalar(f.path)).join(", ")}) ` +
              `WHERE collection = '${collection.replaceAll("'", "''")}'${
                some ? ` AND ${some}` : ""
              }`,
          );
        }
      }
      // Indexes no longer declared go.
      const existing = writer.prepare(
        "SELECT name FROM main.sqlite_master WHERE type = 'index' AND name LIKE 'ix\\_%' ESCAPE '\\'",
      ).all() as { name: string }[];
      for (const { name } of existing) {
        if (!wanted.has(name)) writer.exec(`DROP INDEX main.${quote(name)}`);
      }
      // New indexes have no statistics yet.
      const had = new Set(existing.map(({ name }) => name));
      if ([...wanted].some((name) => !had.has(name))) {
        analyze();
      }
      lists.declare(holding, scalars);
      if (owned !== undefined) lists.settle(owned);
    },
    /**
     * One read-only statement. On the file itself (the runtime's own SQLite):
     * apart, in a process of its own on a read-only connection (apart.ts),
     * killed at its timeout. Else (a database opened another way, or none
     * this process can open again) on the reading connection, writes
     * refused meanwhile, a pragma only from those that only read, and no
     * timeout: SQLite runs it synchronously, one at a time. A query stops at
     * its limit in SQLite, and its rows at `bytes`.
     */
    async inspect(sql, params = [], asked = {}) {
      const { text, keyword } = checked(sql, "sqlite", "read");
      const bound = params.map(bindable);
      const { limit, bytes } = asked;
      const query = limit !== undefined && QUERIES.has(keyword)
        ? `SELECT * FROM (\n${text}\n) LIMIT ${Math.max(0, Math.floor(limit))}`
        : text;
      try {
        if (!inline) {
          try {
            const got = await capped(() =>
              readApart(options.path, query, bound, { timeout: asked.timeout, bytes })
            );
            const rows: Inspected = upTo(got as Row[], limit);
            return got.cut ? Object.assign(rows, { cut: true as const }) : rows;
          } catch (error) {
            const { code, why } = error as { code?: string; why?: string };
            if (code !== "unstarted") throw error;
            // No process of this runtime starts here: read on the reading connection.
            inline = why ?? "no read's process starts here";
          }
        }
        if (!warned) {
          warned = true;
          console.warn(
            `pairz: maintenance reads of ${options.path} run on the store's own connection, ` +
              `one at a time, with no timeout: ${inline}.`,
          );
        }
        if (keyword === "PRAGMA" && !reading(text)) {
          throw invalid(
            "A pragma here only reads, as `PRAGMA name` or `PRAGMA name(table)`: one that " +
              "sets something would stay on the connection.",
          );
        }
        // Synchronous: nothing else runs on the reading connection meanwhile.
        committed.exec("PRAGMA query_only = 1");
        try {
          const rows: Inspected = upTo(
            committed.prepare(query).all(...bound) as Row[],
            limit,
            bytes,
          );
          return Object.assign(rows, { inline: true as const });
        } finally {
          committed.exec("PRAGMA query_only = 0");
        }
      } catch (error) {
        throw refused(error);
      }
    },
    describe(collections) {
      for (const [name, def] of Object.entries(collections)) {
        if (TABLES.has(name)) continue;
        const fields = Object.keys(
          (def as { properties?: Record<string, unknown> }).properties ?? {},
        ).filter((field) => field !== "_id");
        const columns = fields.map((field) =>
          `json_extract(doc, '$."${field.replaceAll('"', "").replaceAll("'", "''")}"') AS ${
            quote(field)
          }`
        );
        writer.exec(`DROP VIEW IF EXISTS main.${quote(name)}`);
        writer.exec(
          `CREATE VIEW main.${quote(name)} AS SELECT ${["id AS _id", ...columns].join(", ")} ` +
            `FROM nodes WHERE collection = '${name.replaceAll("'", "''")}' ORDER BY rowid`,
        );
      }
    },
    roundTrips: () => statements,
    close() {
      writer.close();
      committed.close();
      return Promise.resolve();
    },
  };
}
