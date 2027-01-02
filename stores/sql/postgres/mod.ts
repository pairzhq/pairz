/**
 * PostgreSQL storage adapter on Ominipg: a PostgreSQL server for a
 * `postgres://` URL, or PGlite in this process for `:memory:` and files.
 *
 * A store holds one tenant's data (an org's) in a schema other tenants may
 * share: every statement it makes names its tenant, so isolation never
 * depends on anything outside the store, and a tenant's rows copy elsewhere
 * unchanged (`tenants.ts`). Small orgs can share a few schemas and a big one
 * have its own: placement is the host's choice. Without a `tenant`, a store
 * is its schema's only tenant (""), with the same tables.
 *
 * There are five tables: `events`, `nodes` (documents as jsonb), `edges`,
 * `vectors` and `blobs` (bytea), plus `meta` for each tenant's fencing epoch
 * and Processor positions (`layout.ts`). MongoDB filters and sorts become SQL
 * over the jsonb (`dialect.ts`), and so do most updates (`update.ts`); the
 * rest read the matching documents, apply the reference operators and write
 * them back, in the same transaction.
 *
 * Connections come from a pool (`pool.ts`): one shared by every store the
 * process opens, or one of the store's own for a URL. The owner commits
 * through its write lane and reads committed state through its read lane.
 * PGlite has a single connection, so its reads wait for an open transaction.
 */
import type { JSONSchema } from "../../../runtime/define.ts";
import { failure, invalid } from "../../../runtime/errors.ts";
import { applyUpdate, seedOf } from "../../../runtime/mongo.ts";
import { checkBlobId } from "../../../runtime/blobs.ts";
import { canonical } from "../../../runtime/registry.ts";
import { reachOf, type Stamped, stamped, USAGE } from "../../../runtime/usage-rows.ts";
import {
  type Actor,
  type Blob,
  type Change,
  type Command,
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
import { type Bind, page, partial, type Scalars, scalarsOf, where } from "../shared/filter.ts";
import { among, ENTRIES, type ListIndex, pageOf } from "../shared/lists.ts";
import { listRead } from "../../../runtime/lists.ts";
import { entryTables, listsOf } from "./lists.ts";
import { held, postgres, postgresAggregates, scalar } from "./dialect.ts";
import { grouped } from "../shared/aggregate.ts";
import { asksOwn, USAGE_SCALARS, usageDoc } from "../shared/usage.ts";
import { expression } from "./update.ts";
import {
  constant,
  countedFields,
  countFields,
  FIRST_USE,
  forget,
  ident,
  indexPayloads,
  type Layout,
  making,
  others,
  PAYLOADS,
  prepare,
  remembered,
  type Row,
  type Session,
  TABLES,
} from "./layout.ts";
import { defaultSchema } from "./legacy.ts";
import { type PostgresPool, postgresPool } from "./pool.ts";
import { dropTenant } from "./tenants.ts";
import { statement } from "../shared/statement.ts";
import { allowed, alone, confined, connect, noRole, triggers } from "./maintenance.ts";
import { connections } from "../shared/capped.ts";
import { upTo, weight } from "../shared/rows.ts";

export { type Lease, lease, type LeaseOptions } from "./lease.ts";
export { type PostgresPool, postgresPool } from "./pool.ts";
export {
  aggregateTenants,
  copyTenant,
  dropTenant,
  exportTenant,
  type Location,
} from "./tenants.ts";

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

const duplicateKey = (collection: string, id: string) =>
  Object.assign(new Error(`Duplicate _id "${id}" in "${collection}"`), { code: "duplicate_key" });

/**
 * After `INSERT … ON CONFLICT DO NOTHING RETURNING`, the first document that
 * didn't go in: its _id was taken, or repeated among the documents themselves.
 */
const notInserted = (docs: [string, Doc][], inserted: [string, string][]) => {
  const fresh = new Set(inserted.map((key) => JSON.stringify(key)));
  const seen = new Set<string>();
  for (const [collection, doc] of docs) {
    const key = JSON.stringify([collection, doc._id]);
    if (seen.has(key) || !fresh.has(key)) return duplicateKey(collection, doc._id);
    seen.add(key);
  }
};

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Numbered parameters ($1, $2, …) in the order they are bound. */
/** `nearest` ranks a pool of `limit × NEAR_POOL` vectors (at least NEAR_MIN) first, NEAR_WIDEN times wider each time the filter leaves too few. */
const NEAR_POOL = 5;
const NEAR_MIN = 50;
const NEAR_WIDEN = 8;

const binder = () => {
  const params: unknown[] = [];
  const bind: Bind = (value) => `$${params.push(value)}`;
  return { bind, params };
};

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Statements a cursor can hold, so a read stops at its limit. */
const CURSORS = new Set(["SELECT", "WITH", "VALUES", "TABLE"]);

const sharedSchema = () =>
  Object.assign(
    new Error("This store shares its schema with other tenants: SQL could reach theirs."),
    { code: "shared_schema" },
  );

/**
 * A database's refusal of maintenance SQL, said so: `read_only` (a write in
 * a read), `timeout` (it ran too long), else `sql`, with its SQLSTATE.
 */
const refused = (error: unknown) => {
  const state = (error as { code?: unknown })?.code;
  if (typeof state !== "string" || !/^[0-9A-Z]{5}$/.test(state)) return error;
  const code = state === "25006" ? "read_only" : state === "57014" ? "timeout" : "sql";
  return Object.assign(new Error(error instanceof Error ? error.message : String(error)), {
    code,
    state,
  });
};

/** A reading that stops at the rows it fetched: nothing it did is kept. */
const READ = Symbol("read");

const triggered = () =>
  failure(
    "forbidden",
    "The store's tables have a trigger, which the store never makes: someone else did, so " +
      "maintenance SQL doesn't run (and what made one is rolled back).",
  );

const stateChanged = () =>
  failure(
    "forbidden",
    "The statement changed the store's own state (meta: its fencing epoch or Processors' " +
      "positions): it was rolled back.",
  );

/**
 * A document (a jsonb expression) without the private fields at these dot
 * paths, as the log keeps it. As in JavaScript, a path through an array
 * reaches nothing (`#-` would take its keys for indexes).
 */
const unlogged = (doc: string, fields: string[], bind: Bind) => {
  const path = (keys: string[]) =>
    `ARRAY[${keys.map((k) => `${bind(k)}::text`).join(", ")}]::text[]`;
  return fields.reduce((at, field) => {
    const keys = field.split(".");
    return `(${at} #- CASE WHEN jsonb_typeof(${doc} #> ${path(keys.slice(0, -1))}) = 'object' ` +
      `THEN ${path(keys)} ELSE '{}'::text[] END)`;
  }, doc);
};

/** A short hash, the same for the same text: names and fingerprints for what a store makes. */
const hash = (text: string) => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
};

/** Each event once: an id given twice in one commit is one event. */
const unique = <E extends { id: string }>(events: E[]) => {
  const seen = new Set<string>();
  return events.filter((e) => !seen.has(e.id) && seen.add(e.id));
};

/** Events a statement takes at most: its parameters are 65,535, and its text held whole. */
const MOST = 1000;

type Emission = Emitted & { id: string };

const identified = (event: Emitted): Emission => ({
  ...event,
  id: event.id ?? crypto.randomUUID(),
});

/** A transaction's events as it commits them, now. */
const committing = (emitted: Emission[]) => {
  const now = new Date().toISOString();
  return unique(emitted).map((e) => stamped(e, now));
};

/** Events, by seq, a statement of the actors' migration looks at, at most (see `migrateActors`). */
const WINDOW = 5000;
/**
 * About how many bytes of actors, as stored (compressed), the migration reads
 * at once (one larger, alone).
 */
const CHUNK = 512 * 1024;
/** The meta key holding the last event the actors' migration looked at (`Store.migrateActors`). */
const MARK = "migration:actors:seq";

/**
 * Whether the actor `json` may be of before actors kept their facts (see
 * `Store.migrateActors`): it came via someone and says no `behalf`, or works
 * for someone who came via another, or for one who works for someone.
 * `rewrite` says which are.
 */
const stale = (json: string) =>
  `(((${json}) -> 'via') IS NOT NULL AND ((${json}) -> 'behalf') IS NULL OR ` +
  `((${json}) -> 'for' -> 'via') IS NOT NULL OR ((${json}) -> 'for' -> 'for') IS NOT NULL)`;

/** A page's seqs, in runs of about `CHUNK` bytes of actors each. */
function chunks(page: Row[]): number[][] {
  const runs: number[][] = [];
  let bytes = Infinity;
  for (const row of page) {
    const size = Number(row.size);
    if (bytes + size > CHUNK) {
      runs.push([]);
      bytes = 0;
    }
    runs.at(-1)!.push(Number(row.seq));
    bytes += size;
  }
  return runs;
}

export async function postgresStore(options: {
  /** A database for this store alone: it opens its own connections, and closes them with itself. */
  url?: string;
  /** Or connections shared with the process's other stores (`postgresPool`); the host closes it. */
  pool?: PostgresPool;
  schema?: string;
  /** Whose data this is (an org's id). Without one, the store is its schema's only tenant (""). */
  tenant?: string;
  /** Hears every SQL statement sent, for debugging. */
  trace?: (sql: string) => void;
  /**
   * Who maintenance SQL runs as (`inspect`, a transaction's `execute`; see
   * maintenance.ts), on a server, where raw SQL needs one or the other:
   * `url`, a role of its own, holding exactly maintenance's grants on this
   * schema; or, deliberately, `storeRole: true`, the store's own role (this
   * store's `url`, or its pool's), so the key may do whatever that role may,
   * dropping its tables included. Not both. Either way a new connection for
   * each statement, closed after, `connections` at most at once (2).
   */
  maintenance?:
    | { url: string; storeRole?: never; connections?: number }
    | { storeRole: true; url?: never; connections?: number };
}): Promise<
  Store & {
    /** Exposes each collection as a SQL view of its schema's top-level fields. */
    describe(collections: Record<string, JSONSchema>): Promise<void>;
    index(
      collections: Record<string, IndexSpec[]>,
    ): Promise<void | { rest(): Promise<void> }>;
    /**
     * Runs one read-only statement, for inspection and maintenance tools; in
     * a schema of its own only.
     */
    inspect(
      sql: string,
      params?: unknown[],
      options?: { limit?: number; timeout?: number; bytes?: number },
    ): Promise<Inspected>;
    /** Deletes everything this store holds, then closes: a tenant gone for good. */
    drop(): Promise<void>;
  }
> {
  if (!options.url === !options.pool) throw new Error("postgresStore takes a url or a pool");
  const storeRole = options.maintenance?.storeRole === true;
  if (storeRole && options.maintenance?.url !== undefined) {
    throw new Error(
      "postgresStore's maintenance runs as a role of its own (url) or as the store's own role " +
        "(storeRole: true), not both",
    );
  }
  const tenant = options.tenant ?? "";
  if (tenant.includes("\u0000")) throw new Error("A tenant can't contain a NUL character");
  const own = !options.pool;
  // A pool of its own holds what a store alone may need: an owner's commits run together.
  const pool = options.pool ?? await postgresPool({ url: options.url!, writes: 5, reads: 5 });
  let schema: string;
  try {
    // The default, `app`; or where a release before 1.0 left the store, used there (legacy.ts).
    schema = options.schema ?? await defaultSchema(pool);
  } catch (error) {
    if (own) await pool.close();
    throw error;
  }
  /** Which store this is, in what a fenced owner logs: never its URL, which may hold a password. */
  const which = `postgres schema ${JSON.stringify(schema)}` +
    (tenant ? `, tenant ${JSON.stringify(tenant)}` : "");
  const t = (table: string) => `${ident(schema)}.${table}`;
  /** This store's tenant, as SQL: every statement names it. */
  const T = constant(tenant);
  const writer = pool.writes;
  const committed = pool.reads;
  /** Maintenance connections open at once, at most so many. */
  const capped = connections(options.maintenance?.connections ?? 2);
  /**
   * Maintenance SQL's settings, for its transaction only: strings read as the
   * statement check reads them, the views show this tenant, unqualified names
   * are the schema's (then `public`'s, then the catalog's, and a temporary
   * object's last: none stands in for a catalog), and a statement runs at
   * most `timeout` ms.
   */
  const scoped = (timeout?: number) =>
    `pg_catalog.set_config('standard_conforming_strings', 'on', true), ` +
    `pg_catalog.set_config('runtime.tenant', ${T}, true), ` +
    `pg_catalog.set_config('search_path', ` +
    `${constant(`${ident(schema)}, public, pg_catalog, pg_temp`)}, true)` +
    (timeout !== undefined && Number.isFinite(timeout) && timeout > 0
      ? `, pg_catalog.set_config('statement_timeout', ${
        constant(String(Math.ceil(timeout)))
      }, true)`
      : "");
  /**
   * What the store's checks after a statement read by: the catalog, then a
   * temporary object last, whatever the statement set (in its transaction).
   */
  const settled = "SELECT pg_catalog.set_config('search_path', 'pg_catalog, pg_temp', true)";
  /**
   * The role check on a server, on the connection maintenance SQL runs on:
   * a role of its own holds exactly maintenance's grants; the store's own
   * role can't run server commands or reach its files (maintenance.ts).
   */
  const checked = (db: Session) => storeRole ? confined(db) : allowed(db, schema);
  let layout: Layout;
  try {
    layout = await prepare(pool, schema);
  } catch (error) {
    if (own) await pool.close();
    throw error;
  }
  let closed = false;
  const close = async () => {
    closed = true;
    if (own) await pool.close();
  };
  let statements = 0;
  const trace = options.trace;
  const run = async (db: Session, sql: string, params: unknown[] = []) => {
    if (closed) throw new Error("This store is closed.");
    statements++;
    trace?.(sql);
    return (await db.query(sql, params)).rows;
  };
  /** A session whose statements count as this store's, and are traced. */
  const counted = (db: Session): Session => ({
    query: async (sql, params) => ({ rows: await run(db, sql, params) }),
  });

  // Vectors are pgvector's where the database has it (PGlite always does), and
  // jsonb otherwise, ranked in JavaScript.
  const pgvector = layout.vector;
  const kind = pgvector ? "vector" : "jsonb";

  const event = (row: Row): Event => ({
    seq: Number(row.seq),
    id: String(row.id),
    type: String(row.type),
    data: row.data as Record<string, unknown>,
    ...(row.cause === null ? {} : { cause: String(row.cause) }),
    ...(row.actor == null ? {} : { actor: row.actor as Event["actor"] }),
    ...(row.usage == null ? {} : { usage: row.usage as Event["usage"] }),
    at: String(row.at),
  });

  /**
   * Writes run together, as they come, except one that runs alone: it waits
   * for those running to end, and those after it wait for it. (A write whose
   * events can't be counted before it runs is one; see `take`.)
   */
  const waiting: { alone: boolean; start(): void }[] = [];
  let running = 0;
  let solo = false;
  const pump = () => {
    while (waiting.length && !solo && !(waiting[0].alone && running)) {
      const next = waiting.shift()!;
      running++;
      solo = next.alone;
      next.start();
    }
  };
  const gate = <R>(alone: boolean, work: () => Promise<R>): Promise<R> =>
    new Promise<R>((resolve, reject) => {
      waiting.push({
        alone,
        // Work that throws before it returns a promise fails like one that rejects.
        start: () =>
          void (() => {
            try {
              return work();
            } catch (error) {
              return Promise.reject(error);
            }
          })().then(resolve, reject).finally(() => {
            running--;
            if (alone) solo = false;
            pump();
          }),
      });
      pump();
    });

  /**
   * The highest seq given out in this tenant's log, loaded when the store
   * opens. The owner is its tenant's only writer (fenced by its epoch), so
   * the store numbers events itself, in memory, and writes explicit values.
   * Writes running together each take a range of numbers before they are
   * sent, one no other write gets, and number what they record from its
   * start. Numbers a write doesn't use stay a gap, as a sequence leaves one;
   * no number is given twice, even when a write's outcome is unknown. A write
   * whose events can't be counted before it runs, runs alone, numbering from
   * the last given out.
   */
  let last: number | undefined;
  /** The epoch this store opened at, once it's its tenant's owner. */
  let epoch: number | undefined;
  /**
   * The seq before a write's first event, `count` numbers taken (none, alone:
   * it numbers on from the last). Before opening, from the log itself: such a
   * write is fenced anyway.
   */
  const take = (count: number | "alone") => {
    if (last === undefined) {
      return `(SELECT coalesce(max(seq), 0) FROM ${t("events")} WHERE tenant = ${T})`;
    }
    const before = last;
    if (count !== "alone") last += count;
    return `${before}::bigint`;
  };
  /** What a write that ran alone numbered: the last given out moves past it. */
  const numbered = (seqs: number[]) => {
    for (const seq of seqs) if (last !== undefined && seq > last) last = seq;
  };
  const load = async () => {
    const [row] = await run(
      writer,
      `SELECT coalesce(max(seq), 0) AS seq FROM ${t("events")} WHERE tenant = ${T}`,
    );
    return Number(row.seq);
  };

  /**
   * Appends events to the tenant's log, numbered on from `before`: `source`
   * yields rows (id, type, data, cause, actor, usage, at), ordered by `order`. An id
   * already in the log was committed by an earlier attempt: it is skipped,
   * its number left unused.
   */
  const appending = (source: string, order: string, before: string, condition = "TRUE") =>
    `INSERT INTO ${t("events")} (tenant, seq, id, type, data, cause, actor, usage, at) SELECT ` +
    `${T}, ${before} + row_number() OVER (ORDER BY ${order}), x.id, x.type, x.data, x.cause, ` +
    `x.actor, x.usage, x.at FROM (${source}) x WHERE ${condition} ON CONFLICT (tenant, id) DO ` +
    `NOTHING`;

  // Collections with declared indexes: their fields' types, for filters to use the indexes.
  // Such a collection is named literally in queries, as its partial indexes are.
  const scalars = new Map<string, Scalars>();
  /** Their indexes whose fields are all scalars: those PostgreSQL keeps itself. */
  const plain = new Map<string, IndexSpec[]>();
  const named = (collection: string, bind: Bind) =>
    scalars.has(collection) ? literal(collection) : bind(collection);
  /** An index's name: short, and the same for the same collection, fields and documents. */
  const indexName = (collection: string, fields: string[], some?: string) =>
    // Indexes lead with the tenant, and hold NULL first (see the dialect's `sorted`).
    `ix_${
      hash([collection, ...fields, "nulls first", "tenant", ...some ? [some] : []].join("\u0000"))
    }`;

  /**
   * Work in a transaction only this tenant's owner commits: one that lost the store writes nothing.
   * Its first statement is unparameterized, so Ominipg sends it together with BEGIN; FOR SHARE
   * waits for a newer owner's claim to settle, then sees it.
   */
  const fencedly = (owner: number, work: (tx: Session) => Promise<unknown>) =>
    writer.transaction(async (tx: Session) => {
      const [fence] = await run(
        tx,
        `SELECT value FROM ${t("meta")} WHERE tenant = ${T} AND key = 'epoch' FOR SHARE`,
      );
      if (Number(fence?.value) !== owner) throw fenced(which, Number(fence?.value));
      await work(tx);
    });
  /** Its indexes that hold a list, which the store keeps itself (lists.ts). */
  const lists = listsOf({ schema, tenant, run, fencedly, writer });
  /** How a read goes through one of them, when one serves it best. */
  const through = (collection: string, filter?: Filter, sort?: FindOptions["sort"]) =>
    listRead(lists.of(collection), plain.get(collection) ?? [], filter, sort);
  /** A filter on a collection's documents, as a condition its indexes serve. */
  const served = (collection: string, filter: Filter, bind: Bind) => {
    const read = through(collection, filter);
    const types = scalars.get(collection);
    return read ? among(read, lists.sql, bind, types) : where(filter, postgres, bind, types);
  };

  /**
   * A statement that writes a collection's documents, which keeps the entries of their lists too
   * where it has such an index; it returns these columns of each. `gone`: it deletes them.
   */
  const keeping = (
    collection: string,
    statement: string,
    { returning, fresh, gone }: { returning?: string; fresh?: boolean; gone?: boolean } = {},
  ) => {
    const entries = lists.keep(
      collection,
      `SELECT n, id, ${gone ? "NULL::jsonb AS doc" : "doc"} FROM w`,
      { fresh },
    );
    return entries.length
      ? `WITH w AS (${statement} RETURNING n, id, doc), ${entries.join(", ")} ` +
        `SELECT ${returning ?? "1"} FROM w`
      : statement + (returning ? ` RETURNING ${returning}` : "");
  };
  /** A RETURNING of these columns, or of none. */
  const returning = (columns: string[]) => columns.length ? ` RETURNING ${columns.join(", ")}` : "";
  /** The same, of documents held back that a CTE named `docs` inserts: what it returns more, and CTEs. */
  const keepingHeld = (docs: [string, Doc][]) => {
    const entries = [...new Set(docs.map(([collection]) => collection))].flatMap((collection) =>
      lists.keep(
        collection,
        `SELECT n, id, doc FROM docs WHERE collection = ${literal(collection)}`,
        { fresh: true, as: "_held" },
      )
    );
    return { entries, returns: entries.length ? ["n", "id", "doc", "collection"] : [] };
  };

  /**
   * Where a collection's documents are read: FROM and what keeps to it, the
   * dialect and the indexed fields its filters are written with, the columns
   * a document is made of, and how. `own`: see ../shared/usage.ts.
   */
  const source = (collection: string, filter: Filter, bind: Bind, own = false) => {
    if (collection !== USAGE) {
      return {
        from: `${t("nodes")} WHERE tenant = ${T} AND collection = ${named(collection, bind)}`,
        dialect: postgres,
        scalars: scalars.get(collection),
        where: served(collection, filter, bind),
        columns: "doc",
        read: (row: Row) => row.doc as Doc,
      };
    }
    const { events, since, until } = reachOf(filter);
    const reach = (events ? ` AND e.id = ANY(${bind(events)}::text[])` : "") +
      (since === undefined ? "" : ` AND e.at COLLATE "C" >= ${bind(since)}::text`) +
      (until === undefined ? "" : ` AND ${FIRST_USE} <= ${bind(until)}::text`);
    const id = "e.id || '#' || (u.i - 1)";
    // Put in, they're worked out once a row (OFFSET 0), not each time a condition reads them.
    const [doc, once] = own
      ? [`u.doc || jsonb_build_object('_id', ${id}, 'event', e.id)`, " OFFSET 0"]
      : ["u.doc", ""];
    return {
      from: `(SELECT ${id} AS id, e.id AS event, e.seq, u.i, ${doc} AS doc FROM ${t("events")} e ` +
        `CROSS JOIN LATERAL jsonb_array_elements(e.usage) WITH ORDINALITY u(doc, i) WHERE ` +
        `e.tenant = ${T} AND e.usage IS NOT NULL${reach}${once}) entry WHERE TRUE`,
      dialect: { ...postgres, natural: "seq, i" },
      scalars: USAGE_SCALARS,
      where: where(filter, postgres, bind, USAGE_SCALARS),
      columns: "id, event, doc",
      read: (row: Row) => usageDoc(row.id, row.event, row.doc as Record<string, unknown>),
    };
  };

  const reader = (db: Session): Reader => {
    const find: Reader["find"] = async (collection, filter = {}, options = {}) => {
      const { bind, params } = binder();
      const read = options.limit === undefined
        ? undefined
        : through(collection, filter, options.sort);
      if (read?.sorted) {
        const sql = pageOf(read, options, lists.sql, bind, scalars.get(collection));
        return (await run(db, sql, params)).map((row) => row.doc as Doc);
      }
      const at = source(collection, filter, bind, asksOwn(filter, options.sort));
      const sql = `SELECT ${at.columns} FROM ${at.from} AND ${at.where}` +
        page(options, at.dialect, bind, at.scalars);
      return (await run(db, sql, params)).map(at.read);
    };
    return {
      find,
      async nearest(collection, field, query, options = {}) {
        const { bind, params } = binder();
        const join = `FROM ${t("nodes")} n JOIN ${t("vectors")} v ON v.tenant = n.tenant AND ` +
          `v.collection = n.collection AND v.node = n.id WHERE n.tenant = ${T} AND n.collection = ` +
          `${named(collection, bind)} AND v.field = ${bind(field)} AND ${
            where(options.filter ?? {}, postgres, bind, scalars.get(collection))
          }`;
        const limit = options.limit ?? 10;
        if (pgvector) {
          // Rank the vectors alone first, then read and filter only the documents
          // of the nearest: reading every document before ranking cost ~0.7 s at
          // 3,000 memories, ranking alone ~20 ms. The pool is every vector as near
          // as the `pool`-th (ties included), so anything outside it ranks after
          // all of it: when the filter keeps `limit` of the pool, they are the
          // answer. Else a wider pool, until it holds every vector.
          for (let pool = Math.max(limit * NEAR_POOL, NEAR_MIN);; pool *= NEAR_WIDEN) {
            const p = binder();
            const q = `${p.bind(JSON.stringify(query))}::vector`;
            const c = named(collection, p.bind);
            const rows = await run(
              db,
              `WITH d AS MATERIALIZED (SELECT v.node, v.embedding <=> ${q} AS dist FROM ` +
                `${t("vectors")} v WHERE v.tenant = ${T} AND v.collection = ${c} AND v.field = ` +
                `${p.bind(field)} AND vector_dims(v.embedding) = ${p.bind(query.length)}), ` +
                `cut AS (SELECT dist FROM d ORDER BY dist LIMIT 1 OFFSET ${p.bind(pool - 1)}), ` +
                `pool AS (SELECT node, dist FROM d WHERE NOT EXISTS (SELECT 1 FROM cut) OR ` +
                `dist <= (SELECT dist FROM cut)) ` +
                `SELECT (SELECT count(*) FROM pool) AS pooled, (SELECT count(*) FROM d) AS total, ` +
                `r.doc, r.score FROM (SELECT 1) one LEFT JOIN LATERAL (SELECT n.doc, 1 - p.dist ` +
                `AS score FROM pool p JOIN ${t("nodes")} n ON n.tenant = ${T} AND n.collection = ` +
                `${c} AND n.id = p.node WHERE ${
                  where(options.filter ?? {}, postgres, p.bind, scalars.get(collection))
                } ORDER BY p.dist, n.n LIMIT ${p.bind(limit)}) r ON TRUE`,
              p.params,
            );
            const found = rows.filter((row) => row.doc != null);
            const { pooled, total } = rows[0] ?? { pooled: 0, total: 0 };
            if (found.length >= limit || Number(pooled) >= Number(total)) {
              return found.map((row) => ({ ...(row.doc as Doc), _score: Number(row.score) }));
            }
          }
        }
        const rows = await run(db, `SELECT n.doc, v.embedding ${join} ORDER BY n.n`, params);
        return rows.flatMap((row) => {
          const embedding = row.embedding as number[];
          return embedding.length === query.length
            ? [{ ...(row.doc as Doc), _score: cosine(embedding, query) }]
            : [];
        }).sort((a, b) => b._score - a._score).slice(0, limit);
      },
      findOne: async (collection, filter, options) =>
        (await find(collection, filter, { ...options, limit: 1 }))[0] ?? null,
      async aggregate(collection, plan) {
        if (!plan.group) return await find(collection, plan.match, plan);
        const { bind, params } = binder();
        const query = grouped({ ...plan, group: plan.group }, postgres, postgresAggregates, bind);
        const at = source(collection, plan.match, bind, asksOwn(plan.match, plan.group));
        const sql = `SELECT ${query.select} FROM ${at.from} AND ${at.where}${query.groupBy}`;
        return query.read(await run(db, sql, params));
      },
      async count(collection, filter = {}) {
        const { bind, params } = binder();
        const at = source(collection, filter, bind, asksOwn(filter));
        const sql = `SELECT count(*)::int AS n FROM ${at.from} AND ${at.where}`;
        return Number((await run(db, sql, params))[0]?.n ?? 0);
      },
      async edges(query) {
        const rows = await run(
          db,
          `SELECT "from", type, "to", data FROM ${t("edges")} WHERE tenant = ${T} AND ` +
            `($1::text IS NULL OR "from" = $1) AND ($2::text IS NULL OR type = $2) AND ` +
            `($3::text IS NULL OR "to" = $3)`,
          [query.from ?? null, query.type ?? null, query.to ?? null],
        );
        return rows.map((row) => ({
          from: String(row.from),
          type: String(row.type),
          to: String(row.to),
          ...(row.data === null ? {} : { data: row.data as Record<string, unknown> }),
        }));
      },
      async blob(id) {
        const [row] = await run(
          db,
          `SELECT data, type FROM ${t("blobs")} WHERE tenant = ${T} AND id = $1`,
          [checkBlobId(id)],
        );
        if (!row) return null;
        return {
          id,
          data: new Uint8Array(row.data as Uint8Array),
          ...(row.type === null ? {} : { type: String(row.type) }),
        };
      },
      events: async (after, limit = 1000) =>
        (await run(
          db,
          `SELECT * FROM ${t("events")} WHERE tenant = ${T} AND seq > $1 ORDER BY seq LIMIT $2`,
          [after, limit],
        )).map(event),
      related: async (id, types) =>
        (await run(
          db,
          `SELECT * FROM ${t("events")} WHERE tenant = ${T} AND (id = $1 OR cause = $1) AND ` +
            `type = ANY($2::text[]) ORDER BY seq`,
          [id, types],
        )).map(event),
    };
  };

  /**
   * Writes a transaction holds back: inserts and blobs answer nothing the
   * caller doesn't know, so they wait for the transaction's next statement,
   * or go in its last one. A transaction of only these is one statement.
   */
  type Held = { docs: [string, Doc][]; blobs: Blob[] };

  const transaction = (
    tx: Session,
    emitted: Emission[],
    held: Held,
    maintenance: boolean,
  ): Transaction & { flush(): Promise<void> } => {
    /** The ids that went in. With `ifAbsent`, existing ones are left as they are. */
    const insert = async (collection: string, docs: Doc[], ifAbsent = false) => {
      if (!docs.length) return new Set<string>();
      const { bind, params } = binder();
      const values = docs.map((doc) =>
        `(${T}, ${bind(collection)}, ${bind(doc._id)}, ${bind(JSON.stringify(doc))}::jsonb)`
      );
      // ON CONFLICT keeps the transaction usable, and names exactly which ids existed.
      const inserted = await run(
        tx,
        keeping(
          collection,
          `INSERT INTO ${t("nodes")} (tenant, collection, id, doc) VALUES ${values.join(", ")} ` +
            `ON CONFLICT DO NOTHING`,
          { returning: "id", fresh: true },
        ),
        params,
      );
      if (!ifAbsent) {
        const duplicate = notInserted(
          docs.map((doc) => [collection, doc]),
          inserted.map((row) => [collection, String(row.id)]),
        );
        if (duplicate) throw duplicate;
      }
      return new Set(inserted.map((row) => String(row.id)));
    };
    /** Sends what is held back, before any statement that may read or change it. */
    const flush = async () => {
      const docs = held.docs.splice(0);
      const blobs = held.blobs.splice(0);
      for (const collection of new Set(docs.map(([c]) => c))) {
        await insert(collection, docs.filter(([c]) => c === collection).map(([, doc]) => doc));
      }
      for (const blob of blobs) {
        // Content-addressed: an existing id already holds these bytes.
        await run(
          tx,
          `INSERT INTO ${t("blobs")} (tenant, id, data, type) VALUES (${T}, $1, $2, $3) ` +
            `ON CONFLICT DO NOTHING`,
          [blob.id, blob.data, blob.type ?? null],
        );
      }
    };
    const after = <A extends unknown[], R>(f: (...args: A) => Promise<R>) => async (...args: A) => {
      await flush();
      return await f(...args);
    };
    const direct = reader(tx);
    const read: Reader = {
      find: after(direct.find),
      findOne: after(direct.findOne),
      count: after(direct.count),
      aggregate: after(direct.aggregate),
      nearest: after(direct.nearest),
      edges: after(direct.edges),
      blob: after(direct.blob),
      events: after(direct.events),
      related: after(direct.related),
    };
    /**
     * One statement: lock the matching documents, write the new version of
     * each that changes, or insert `seed` when none matched (an upsert), and
     * return every document's before and after. A seed another write made at
     * the same moment is there now: the upsert goes `again`, once, and finds it.
     */
    const modify = async (
      collection: string,
      filter: Filter,
      next: (bind: Bind) => string,
      seed: Doc | undefined,
      many: boolean,
      again = false,
    ): Promise<{ matched: number; modified: number; upsertedId?: string; changes: Change[] }> => {
      // Held documents of other collections go in with this statement: it can't
      // see them (one snapshot), and needn't, as it only touches `collection`.
      const along = held.docs.every(([c]) => c !== collection) ? held.docs.splice(0) : [];
      await flush();
      const { bind, params } = binder();
      // As reads do: its indexes serve the filter.
      const c = named(collection, bind);
      const match = served(collection, filter, bind);
      const limit = many ? "" : " LIMIT 1";
      const value = next(bind);
      const insert = seed
        ? `, ins AS (INSERT INTO ${t("nodes")} (tenant, collection, id, doc) SELECT ${T}, ${c}, ` +
          `${bind(seed._id)}, ${bind(JSON.stringify(seed))}::jsonb WHERE NOT EXISTS ` +
          `(SELECT 1 FROM prev) ON CONFLICT DO NOTHING RETURNING ${
            lists.of(collection).length ? "n, id, doc" : "id"
          })`
        : "";
      const keptAlong = keepingHeld(along);
      const docs = along.length
        ? `, docs AS (INSERT INTO ${t("nodes")} (tenant, collection, id, doc) SELECT ${T}, ` +
          `v.collection, v.id, v.doc FROM (VALUES ${
            along.map(([collection, doc], i) =>
              `(${bind(collection)}::text, ${bind(doc._id)}::text, ${
                bind(JSON.stringify(doc))
              }::jsonb, ${i})`
            ).join(", ")
          }) v(collection, id, doc, i) ORDER BY v.i ON CONFLICT DO NOTHING RETURNING ${
            [...new Set(["collection", "id", ...keptAlong.returns])].join(", ")
          })`
        : "";
      const entries = [
        ...keptAlong.entries,
        ...lists.keep(
          collection,
          `SELECT n, after ->> '_id' AS id, after AS doc FROM upd${
            seed ? " UNION ALL SELECT n, id, doc FROM ins" : ""
          }`,
        ),
      ].map((cte) => `, ${cte}`).join("");
      const [row] = await run(
        tx,
        `WITH prev AS (SELECT id, doc, n FROM ${t("nodes")} WHERE tenant = ${T} AND collection = ` +
          `${c} AND ${match} ORDER BY n${limit} FOR UPDATE), upd AS (UPDATE ${t("nodes")} t SET ` +
          `doc = ${value} FROM prev WHERE t.tenant = ${T} AND t.collection = ${c} AND t.id = ` +
          `ANY (ARRAY (SELECT id FROM prev)) AND t.id = prev.id AND t.doc IS DISTINCT FROM ` +
          `${value} RETURNING prev.doc AS before, t.doc AS ` +
          `after, prev.n)${insert}${docs}${entries} SELECT (SELECT count(*) FROM ` +
          `prev)::int AS matched, ` +
          `(SELECT jsonb_agg(jsonb_build_object('before', before, 'after', after) ORDER BY n) ` +
          `FROM upd) AS updated` +
          (seed ? `, (SELECT count(*) FROM ins)::int AS inserted` : "") +
          (along.length
            ? `, (SELECT jsonb_agg(jsonb_build_array(collection, id)) FROM docs) AS held`
            : ""),
        params,
      );
      const duplicate = along.length &&
        notInserted(along, (row.held ?? []) as [string, string][]);
      if (duplicate) throw duplicate;
      const updated = (row.updated ?? []) as { before: Doc; after: Doc }[];
      const changes: Change[] = updated.map(({ before, after }) => ({
        _id: after._id,
        before,
        after,
      }));
      const matched = Number(row.matched);
      if (!seed || matched) return { matched, modified: changes.length, changes };
      // No match: the seed went in, unless its _id is another document's.
      if (!Number(row.inserted)) {
        // One the filter misses, asked again.
        if (again) throw duplicateKey(collection, seed._id);
        return await modify(collection, filter, next, seed, many, true);
      }
      return {
        matched: 0,
        modified: 0,
        upsertedId: seed._id,
        changes: [{ _id: seed._id, before: null, after: seed }],
      };
    };
    const write = (collection: string, doc: Doc) =>
      run(
        tx,
        keeping(
          collection,
          `UPDATE ${t("nodes")} SET doc = $3::jsonb WHERE tenant = ${T} AND collection = $1 AND ` +
            `id = $2`,
        ),
        [collection, doc._id, JSON.stringify(doc)],
      );
    return {
      ...read,
      flush,
      async insert(collection, docs, options = {}) {
        if (options.ifAbsent) {
          // What goes in is known only once sent: sent now, in order after what is held.
          await flush();
          const fresh = await insert(collection, docs, true);
          const changes = docs.filter((doc) => fresh.delete(doc._id))
            .map((doc) => ({ _id: doc._id, before: null, after: doc }));
          return { changes };
        }
        held.docs.push(...docs.map((doc): [string, Doc] => [collection, doc]));
        return {
          changes: docs.map((doc) => ({ _id: doc._id, before: null, after: doc })),
        };
      },
      async update(collection, filter, update, options = {}) {
        const seed = options.upsert ? applyUpdate(seedOf(filter), update, true) : undefined;
        const fast = expression(update);
        if (fast) return await modify(collection, filter, fast, seed, options.many ?? false);
        await flush();
        // Other operators ($setOnInsert, $min, $push with nested paths…): read, apply, write. What's
        // read stays locked until this commits, in the order `modify` locks in, so another
        // update of it waits, and applies to what this one leaves.
        const { bind, params } = binder();
        const at = source(collection, filter, bind);
<<<<<<< HEAD
        const found = (await run(
          tx,
          `SELECT ${at.columns} FROM ${at.from} AND ${at.where}${
            page(options.many ? {} : { limit: 1 }, at.dialect, bind)
          } FOR UPDATE`,
          params,
        )).map(at.read);
=======
        const matching = `SELECT ${at.columns} FROM ${at.from} AND ${
          where(filter, at.dialect, bind, at.scalars)
        }${page(options.many ? {} : { limit: 1 }, at.dialect, bind)} FOR UPDATE`;
        let found = (await run(tx, matching, params)).map(at.read);
        if (!found.length && seed) {
          if ((await insert(collection, [seed], true)).size) {
            return {
              matched: 0,
              modified: 0,
              upsertedId: seed._id,
              changes: [{ _id: seed._id, before: null, after: seed }],
            };
          }
          // Its _id is taken: made at the same moment, it's there now; or the filter misses it.
          found = (await run(tx, matching, params)).map(at.read);
          if (!found.length) throw duplicateKey(collection, seed._id);
        }
>>>>>>> origin/fix/first-visit
        const changes: Change[] = [];
        for (const doc of found) {
          const next = applyUpdate(doc, update);
          if (same(next, doc)) continue;
          await write(collection, next);
          changes.push({ _id: doc._id, before: doc, after: next });
        }
        return { matched: found.length, modified: changes.length, changes };
      },
      async replace(collection, filter, doc, options = {}) {
        const seed = options.upsert ? { ...doc, _id: seedOf(filter)._id } : undefined;
        const { modified: _, ...result } = await modify(
          collection,
          filter,
          (bind) => `jsonb_set(${bind(JSON.stringify(doc))}::jsonb, '{_id}', to_jsonb(t.id))`,
          seed,
          false,
        );
        return result;
      },
      async delete(collection, filter, options = {}) {
        await flush();
        const { bind, params } = binder();
        const c = named(collection, bind);
        const rows = await run(
          tx,
          keeping(
            collection,
            `DELETE FROM ${t("nodes")} t WHERE t.tenant = ${T} AND t.collection = ${c} AND ` +
              `t.id = ANY (ARRAY (SELECT id FROM ${t("nodes")} WHERE tenant = ${T} AND ` +
              `collection = ${c} ` +
              `AND ${served(collection, filter, bind)}${
                page(options.many ? {} : { limit: 1 }, postgres, bind)
              }))`,
            { returning: "doc, n", gone: true },
          ),
          params,
        );
        const gone = rows.sort((a, b) => Number(a.n) - Number(b.n)).map((row) => row.doc as Doc);
        return {
          deleted: gone.length,
          changes: gone.map((doc) => ({ _id: doc._id, before: doc, after: null })),
        };
      },
      async rewrite(collection, docs) {
        await flush();
        await run(
          tx,
          keeping(
            collection,
            `UPDATE ${t("nodes")} t SET doc = v.made::jsonb FROM unnest($2::text[], $3::text[]) ` +
              `AS v (key, made) WHERE t.tenant = ${T} AND t.collection = $1 AND t.id = v.key`,
          ),
          [collection, docs.map((doc) => doc._id), docs.map((doc) => JSON.stringify(doc))],
        );
      },
      async clear(collection) {
        await flush();
        const [row] = await run(
          tx,
          `WITH v AS (DELETE FROM ${t("vectors")} WHERE tenant = ${T} AND collection = $1), n AS ` +
            `(DELETE FROM ${t("nodes")} WHERE tenant = ${T} AND collection = $1 RETURNING 1)${
              lists.of(collection).map(({ name }) =>
                `, ${name} AS (DELETE FROM ${t(name)} WHERE tenant = ${T})`
              ).join("")
            } SELECT count(*)::int AS n FROM n`,
          [collection],
        );
        return Number(row.n);
      },
      async link(edge: Edge) {
        await flush();
        await run(
          tx,
          `INSERT INTO ${
            t("edges")
          } (tenant, "from", type, "to", data) VALUES (${T}, $1, $2, $3, ` +
            `$4::jsonb) ON CONFLICT (tenant, "from", type, "to") DO UPDATE SET data = EXCLUDED.data`,
          [
            edge.from,
            edge.type,
            edge.to,
            edge.data === undefined ? null : JSON.stringify(edge.data),
          ],
        );
      },
      async unlink(edge) {
        await flush();
        await run(
          tx,
          `DELETE FROM ${t("edges")} WHERE tenant = ${T} AND "from" = $1 AND type = $2 AND ` +
            `"to" = $3`,
          [edge.from, edge.type, edge.to],
        );
      },
      async putBlob(value: Blob) {
        checkBlobId(value.id);
        held.blobs.push(value);
      },
      async putVector(value) {
        await run(
          tx,
          `INSERT INTO ${
            t("vectors")
          } (tenant, collection, node, field, embedding) VALUES (${T}, ` +
            `$1, $2, $3, $4::${kind}) ON CONFLICT (tenant, collection, node, field) DO UPDATE SET ` +
            `embedding = EXCLUDED.embedding`,
          [value.collection, value.doc, value.field, JSON.stringify(value.embedding)],
        );
      },
      async deleteVectors(collection, docs, field) {
        if (!docs.length) return;
        await run(
          tx,
          `DELETE FROM ${t("vectors")} WHERE tenant = ${T} AND collection = $1 AND ` +
            `node = ANY($2::text[])` + (field ? " AND field = $3" : ""),
          field ? [collection, docs, field] : [collection, docs],
        );
      },
      emit(value) {
        emitted.push(identified(value));
      },
      async append(events) {
        await flush();
        return await record(tx, committing(events.map(identified)), {});
      },
      /**
       * One statement, by `events_action`: the tenant's events past their
       * time, of these Actions, lose their payload and say so. Each answers
       * its call when its result was kept whole apart.
       */
      async dropPayloads({ actions, before, limit }) {
        await flush();
        const rows = await run(
          tx,
          `UPDATE ${t("events")} SET data = (data - CASE WHEN type = 'action.started' THEN ` +
            `'input' ELSE 'result' END) || '{"dropped": true}'::jsonb WHERE tenant = ${T} AND ` +
            `seq IN (SELECT seq FROM ${t("events")} WHERE tenant = ${T} AND ${PAYLOADS} AND ` +
            `(data ->> 'action') = ANY($1::text[]) AND at < $2 LIMIT $3) RETURNING CASE WHEN ` +
            `type = 'action.completed' AND data @> '{"private": true}' THEN cause END AS private`,
          [actions, before, limit],
        );
        return {
          dropped: rows.length,
          private: rows.flatMap((row) => row.private == null ? [] : [String(row.private)]),
        };
      },
      /**
       * Maintenance SQL, as it is (runtime/maintain.ts), in a maintenance
       * transaction: alone, so no other write holds numbers for events it
       * might add to the log. The rows it changed are what this
       * transaction's table statistics moved by, in every table. A statement
       * that changes the store's own state (`meta`: the fencing epoch,
       * Processors' positions) is refused, and its transaction rolled back.
       */
      async execute(sql, params = [], options = {}) {
        if (!maintenance) throw invalid("SQL runs only in a maintenance transaction.");
        const { text } = statement(sql, "postgres", "write");
        await flush();
        // Every name the checks read by is qualified: the statement may have made temporary
        // objects named as catalogs, and set the search path, in this transaction.
        const movements = (of = "") =>
          `(SELECT coalesce(pg_catalog.sum(n_tup_ins + n_tup_upd + n_tup_del), 0) FROM ` +
          `pg_catalog.pg_stat_xact_user_tables${of})::pg_catalog.int8`;
        // What moved in every table; and in the documents', and their lists' entries.
        const moved = `${movements()} AS n, ${
          movements(` WHERE relname = 'nodes' OR relname LIKE '${ENTRIES.replace("_", "\\_")}%'`)
        } AS documents`;
        const state = `(SELECT coalesce(pg_catalog.jsonb_object_agg(key, value), ` +
          `'{}'::pg_catalog.jsonb) FROM ${t("meta")} WHERE tenant = ${T})::pg_catalog.text`;
        const [before] = await run(
          tx,
          `SELECT ${scoped(options.timeout)}, ${moved}, ${state} AS state, ` +
            `${triggers(schema)} AS triggers`,
        );
        if (before.triggers) throw triggered();
        let rows: Row[];
        try {
          rows = await run(tx, text, params);
        } catch (error) {
          throw refused(error);
        }
        await run(tx, settled);
        const [after] = await run(
          tx,
          `SELECT ${moved}, ${state} AS state, ${triggers(schema)} AS triggers, (SELECT ` +
            `coalesce(pg_catalog.max(seq), 0) FROM ${t("events")} WHERE tenant = ` +
            `${T}) AS seq`,
        );
        if (after.state !== before.state) throw stateChanged();
        if (after.triggers) throw triggered();
        if (after.documents !== before.documents) lists.wrote();
        // What the role holds is as it was: no large object, setting or grant came of it.
        if (pool.server) await checked(counted(tx));
        // Events it wrote into the log keep their numbers: this commit's go after them.
        if (last !== undefined) last = Math.max(last, Number(after.seq));
        return { rows, changed: Number(after.n) - Number(before.n) };
      },
    };
  };

  /** An event's columns, as VALUES names them, but for its place in the log. */
  const EVENT = "id, type, data, cause, actor, usage, at";
  /** An event as those, each as `bind` writes it, typed: a bare NULL in VALUES would be text. */
  const cells = (e: Stamped, bind: Bind) => {
    const json = (value: unknown) => `${bind(value ? JSON.stringify(value) : null)}::jsonb`;
    return `${bind(e.id)}::text, ${bind(e.type)}::text, ${json(e.data)}, ` +
      `${bind(e.cause ?? null)}::text, ${json(e.actor)}, ${json(e.usage)}, ${bind(e.at)}::text`;
  };
  /** Events as VALUES rows, in order (`i`). */
  const rows = (emitted: Stamped[], bind: Bind) =>
    `SELECT * FROM (VALUES ${
      emitted.map((e, i) => `(${cells(e, bind)}, ${i})`).join(", ")
    }) v(${EVENT}, i)`;
  const committedEvents = (
    emitted: Stamped[],
    inserted: { id: string; seq: number }[],
  ): Event[] => {
    const seqs = new Map(inserted.map((row) => [String(row.id), Number(row.seq)]));
    return emitted.filter((e) => seqs.has(e.id))
      .map((e) => ({ ...e, seq: seqs.get(e.id)! }))
      .sort((a, b) => a.seq - b.seq);
  };

  type Positions = Record<string, number>;
  type Finish = (sql: string) => Promise<{ rows: Row[] }>;

  /**
   * A statement that inserted held documents failed on the primary key: names
   * the duplicate (repeated within them, or already stored), as other stores do.
   */
  const conflict = async (error: unknown, docs: [string, Doc][]) => {
    if (!docs.length || !String(error).includes("nodes_pkey")) return error;
    const seen = new Set<string>();
    for (const [collection, doc] of docs) {
      const key = JSON.stringify([collection, doc._id]);
      if (seen.has(key)) return duplicateKey(collection, doc._id);
      seen.add(key);
    }
    const [row] = await run(
      committed,
      `SELECT collection, id FROM ${t("nodes")} WHERE tenant = ${T} AND (collection, id) IN ` +
        `(SELECT * FROM unnest($1::text[], $2::text[])) LIMIT 1`,
      [docs.map(([collection]) => collection), docs.map(([, doc]) => doc._id)],
    );
    return row ? duplicateKey(String(row.collection), String(row.id)) : error;
  };

  /**
   * The transaction's held writes, events and positions as one statement with
   * no parameters, so it can travel with COMMIT. Text is dollar-quoted with a
   * tag the text can't end early, so nothing needs escaping.
   */
  const final = (emitted: Stamped[], positions: Positions, held: Held) => {
    const text: Bind = (value) => value === null ? "NULL" : constant(String(value));
    const ctes: string[] = [];
    const entries = inOrder(positions).map(([name, seq]) => {
      if (!Number.isSafeInteger(seq)) throw new Error(`Invalid position ${seq}`);
      return `(${T}, ${text(`position:${name}`)}::text, ${seq}::bigint)`;
    });
    if (entries.length) {
      ctes.push(
        `pos AS (INSERT INTO ${t("meta")} (tenant, key, value) VALUES ${entries.join(", ")} ` +
          `ON CONFLICT (tenant, key) DO UPDATE SET value = EXCLUDED.value)`,
      );
    }
    if (held.docs.length) {
      const kept = keepingHeld(held.docs);
      const values = held.docs.map(([collection, doc], i) =>
        `(${text(collection)}::text, ${text(doc._id)}::text, ${
          text(JSON.stringify(doc))
        }::jsonb, ${i})`
      );
      ctes.push(
        `docs AS (INSERT INTO ${t("nodes")} (tenant, collection, id, doc) SELECT ${T}, ` +
          `v.collection, v.id, v.doc FROM (VALUES ${
            values.join(", ")
          }) v(collection, id, doc, i) ` +
          `ORDER BY v.i${returning(kept.returns)})`,
        ...kept.entries,
      );
    }
    if (held.blobs.length) {
      const values = held.blobs.map((b) =>
        `(${T}, ${text(b.id)}::text, decode(${text(hex(b.data))}, 'hex'), ${
          text(b.type ?? null)
        }::text)`
      );
      ctes.push(
        `b AS (INSERT INTO ${t("blobs")} (tenant, id, data, type) VALUES ${values.join(", ")} ` +
          `ON CONFLICT DO NOTHING)`,
      );
    }
    const head = ctes.length ? `WITH ${ctes.join(", ")} ` : "";
    if (!emitted.length) return `${head}SELECT 1`;
    const events = appending(rows(emitted, text), "x.i", take(emitted.length));
    return `${head}${events} RETURNING seq, id`;
  };

  /**
   * Positions in one order, whichever each Processor took its place in: two commits at once lock
   * their rows as they come, and in two orders each would wait for the other (a deadlock).
   */
  const inOrder = (positions: Positions) =>
    Object.entries(positions).sort(([a], [b]) => a < b ? -1 : 1);

  /** Upserts Processor positions into `meta`, as a CTE named `pos`, when there are any. */
  const saving = (positions: Positions, bind: Bind, guard = "") => {
    const entries = inOrder(positions);
    if (!entries.length) return "";
    const values = entries.map(([name, seq]) =>
      `(${bind(`position:${name}`)}::text, ${bind(seq)}::bigint)`
    );
    return `pos AS (INSERT INTO ${t("meta")} (tenant, key, value) SELECT ${T}, p.key, p.value ` +
      `FROM (VALUES ${values.join(", ")}) p(key, value)${guard} ON CONFLICT (tenant, key) DO ` +
      `UPDATE SET value = EXCLUDED.value)`;
  };

  /**
   * Inserts a transaction's events and saves its positions, in one statement
   * (more than `MOST` events, in several). An event id already in the log was
   * committed by an earlier attempt.
   */
  const record = async (
    tx: Session,
    emitted: Stamped[],
    positions: Positions,
  ): Promise<Event[]> => {
    if (emitted.length > MOST) {
      const recorded: Event[] = [];
      for (let i = 0; i < emitted.length; i += MOST) {
        recorded.push(...await record(tx, emitted.slice(i, i + MOST), positions));
      }
      return recorded;
    }
    const { bind, params } = binder();
    const pos = saving(positions, bind);
    const ins = emitted.length
      ? `${appending(rows(emitted, bind), "x.i", take(emitted.length))} RETURNING seq, id`
      : "";
    if (!pos && !ins) return [];
    const sql = ins ? `${pos ? `WITH ${pos} ` : ""}${ins}` : `WITH ${pos} SELECT 1`;
    const inserted = await run(tx, sql, params);
    return ins ? committedEvents(emitted, inserted as { id: string; seq: number }[]) : [];
  };

  /** The fence: this tenant's epoch, locked for share until the statement or transaction ends. */
  const fence = `fence AS (SELECT value FROM ${t("meta")} WHERE tenant = ${T} AND key = 'epoch' ` +
    `FOR SHARE)`;

  /**
   * Held writes, events and positions alone, as one statement that checks the
   * fence itself. A duplicate _id fails it whole, so nothing commits.
   */
  const append = async (
    owner: number,
    emitted: Stamped[],
    positions: Positions,
    held: Held,
  ) => {
    const { bind, params } = binder();
    const epoch = bind(owner);
    const fenced_ = ` WHERE (SELECT value FROM fence) = ${epoch}::bigint`;
    const ctes = [fence];
    if (held.docs.length) {
      const kept = keepingHeld(held.docs);
      const values = held.docs.map(([collection, doc], i) =>
        `(${bind(collection)}::text, ${bind(doc._id)}::text, ${
          bind(JSON.stringify(doc))
        }::jsonb, ${i})`
      );
      ctes.push(
        `docs AS (INSERT INTO ${t("nodes")} (tenant, collection, id, doc) SELECT ${T}, ` +
          `v.collection, v.id, v.doc FROM (VALUES ${values.join(", ")}) v(collection, id, doc, i)` +
          `${fenced_} ORDER BY v.i${returning(kept.returns)})`,
        ...kept.entries,
      );
    }
    if (held.blobs.length) {
      const values = held.blobs.map((b) =>
        `(${bind(b.id)}::text, ${bind(b.data)}::bytea, ${bind(b.type ?? null)}::text)`
      );
      ctes.push(
        `b AS (INSERT INTO ${t("blobs")} (tenant, id, data, type) SELECT ${T}, v.id, v.data, ` +
          `v.type FROM (VALUES ${values.join(", ")}) v(id, data, type)${fenced_} ON CONFLICT ` +
          `DO NOTHING)`,
      );
    }
    if (emitted.length) {
      ctes.push(
        `ins AS (${
          appending(
            rows(emitted, bind),
            "x.i",
            take(emitted.length),
            `(SELECT value FROM fence) = ${epoch}::bigint`,
          )
        } RETURNING seq, id)`,
      );
    }
    const pos = saving(positions, bind, fenced_);
    if (pos) ctes.push(pos);
    const [row] = await run(
      writer,
      `WITH ${ctes.join(", ")} SELECT (SELECT value FROM fence) AS epoch` +
        (emitted.length
          ? `, (SELECT jsonb_agg(jsonb_build_object('seq', seq, 'id', id)) FROM ins) AS inserted`
          : ""),
      params,
    );
    if (Number(row.epoch) !== owner) throw fenced(which, Number(row.epoch));
    return committedEvents(emitted, (row.inserted ?? []) as { id: string; seq: number }[]);
  };

  /**
   * Writes with their events, blobs and positions, as a single statement. A
   * statement on its own is atomic, so there is no BEGIN or COMMIT: one round
   * trip. The fence is checked inside it; if it fails, the statement changes
   * nothing. Lifecycle events are built here in SQL, exactly as the owner
   * builds them for other stores (the runtime tests hold both to it).
   *
   * Every part of a statement sees the same snapshot, so no write may depend
   * on another's effect: each collection gets either inserts, or one update,
   * replace or delete; each edge, one link or unlink. Other commands, and
   * updates that need JavaScript, return undefined (the owner then uses a
   * transaction).
   *
   * An upsert whose document another write made at the same moment fails the
   * statement as its duplicate. It's there now, so the command goes once more
   * and finds it; one the upsert's filter misses fails again.
   */
  const command = (owner: number, c: Command) =>
    stated(owner, c)?.catch((error) => {
      const upserts = c.steps.some((step) =>
        "write" in step && (step.write.op === "update" || step.write.op === "replace") &&
        step.write.options.upsert
      );
      if (!upserts || (error as { code?: string })?.code !== "duplicate_key") throw error;
      return stated(owner, c)!;
    });

  const stated = (owner: number, c: Command) => {
    try {
      for (const blob of c.blobs) checkBlobId(blob.id);
    } catch (error) {
      return Promise.reject(error);
    }
    const writes = c.steps.flatMap((step, i) => "write" in step ? [{ ...step, i }] : []);
    const touched = new Map<string, string>();
    for (const { write: op } of writes) {
      if (op.op === "emit" || (op.op === "update" && !expression(op.update))) return undefined;
      const key = "collection" in op
        ? `nodes:${op.collection}`
        : `edges:${JSON.stringify([op.edge.from, op.edge.type, op.edge.to])}`;
      const kind = op.op === "insert" ? "insert" : "other";
      if (touched.has(key) && (kind === "other" || touched.get(key) === "other")) return undefined;
      touched.set(key, kind);
    }
    // Each write it records takes as many numbers as documents it may change; one of many
    // documents can't say how many, so the command runs alone.
    const alone = writes.some(({ write: op, record }) =>
      record && (op.op === "update" || op.op === "delete") && op.options.many
    );
    const recorded = writes.reduce(
      (sum, { write: op, record }) =>
        sum + (!record ? 0 : op.op === "insert" ? op.docs.length : "collection" in op ? 1 : 0),
      0,
    );
    return gate(alone, async () => {
      const at = new Date().toISOString();
      const { bind, params } = binder();
      const epoch = bind(owner);
      const ok = "EXISTS (SELECT 1 FROM ok)";
      const ctes = [fence, `ok AS (SELECT 1 FROM fence WHERE value = ${epoch}::bigint)`];
      const select = [`(SELECT value FROM fence) AS epoch`];
      // Every event, ordered by its step: emits as given, then each write's own.
      const sources: string[] = [];
      const seeds: (Doc | undefined)[] = [];
      const inserted: [string, Doc][] = [];
      for (const [n, { write: op, record, private: hidden = [], i }] of writes.entries()) {
        let changes = "";
        let seed: Doc | undefined;
        switch (op.op) {
          case "insert": {
            if (!op.docs.length) break;
            if (!op.ifAbsent) {
              inserted.push(...op.docs.map((doc): [string, Doc] => [op.collection, doc]));
            }
            const values = op.docs.map((doc, k) =>
              `(${bind(doc._id)}::text, ${bind(JSON.stringify(doc))}::jsonb, ${k})`
            );
            // No ON CONFLICT: a duplicate _id fails the whole statement, so nothing commits.
            // With `ifAbsent`, existing ids are skipped, and only what went in is returned.
            ctes.push(
              `w${n} AS (INSERT INTO ${t("nodes")} (tenant, collection, id, doc) SELECT ${T}, ${
                bind(op.collection)
              }, v.id, v.doc FROM (VALUES ${values.join(", ")}) v(id, doc, i) WHERE ${ok} ` +
                `ORDER BY v.i${op.ifAbsent ? " ON CONFLICT DO NOTHING" : ""} RETURNING id, doc, n)`,
            );
            changes = `SELECT id, NULL::jsonb AS before, doc AS after, n AS ord FROM w${n}`;
            break;
          }
          case "update":
          case "replace": {
            const collection = named(op.collection, bind);
            const match = served(op.collection, op.filter, bind);
            const many = op.op === "update" && op.options.many;
            const value = op.op === "update"
              ? expression(op.update)!(bind)
              : `jsonb_set(${bind(JSON.stringify(op.doc))}::jsonb, '{_id}', to_jsonb(t.id))`;
            if (op.options.upsert) {
              seed = op.op === "update"
                ? applyUpdate(seedOf(op.filter), op.update, true)
                : { ...op.doc, _id: seedOf(op.filter)._id };
              inserted.push([op.collection, seed]);
            }
            ctes.push(
              `prev${n} AS (SELECT id, doc, n FROM ${t("nodes")} WHERE ${ok} AND tenant = ${T} ` +
                `AND collection = ${collection} AND ${match} ORDER BY n${
                  many ? "" : " LIMIT 1"
                } FOR UPDATE)`,
              `upd${n} AS (UPDATE ${t("nodes")} t SET doc = ${value} FROM prev${n} WHERE ` +
                `t.tenant = ${T} AND t.collection = ${collection} AND t.id = ANY (ARRAY (SELECT ` +
                `id FROM prev${n})) AND t.id = prev${n}.id AND t.doc IS DISTINCT FROM ${value} ` +
                `RETURNING t.id, prev${n}.doc AS before, t.doc AS after, prev${n}.n)`,
            );
            if (seed) {
              ctes.push(
                `ins${n} AS (INSERT INTO ${
                  t("nodes")
                } (tenant, collection, id, doc) SELECT ${T}, ` +
                  `${collection}, ${bind(seed._id)}, ${bind(JSON.stringify(seed))}::jsonb WHERE ` +
                  `${ok} AND NOT EXISTS (SELECT 1 FROM prev${n}) RETURNING id, doc, n)`,
              );
            }
            changes = `SELECT id, before, after, n AS ord FROM upd${n}` +
              (seed ? ` UNION ALL SELECT id, NULL::jsonb, doc, n FROM ins${n}` : "");
            select.push(
              `(SELECT count(*) FROM prev${n})::int AS matched${n}`,
              `(SELECT count(*) FROM upd${n})::int AS modified${n}`,
            );
            break;
          }
          case "delete": {
            const collection = named(op.collection, bind);
            ctes.push(
              `del${n} AS (DELETE FROM ${t("nodes")} t WHERE t.tenant = ${T} AND t.collection = ` +
                `${collection} AND t.id = ANY (ARRAY (SELECT id FROM ${t("nodes")} WHERE ${ok} ` +
                `AND tenant = ${T} AND collection = ${collection} AND ` +
                `${served(op.collection, op.filter, bind)}` +
                `${page(op.options.many ? {} : { limit: 1 }, postgres, bind)})) RETURNING t.id, ` +
                `t.doc, t.n)`,
            );
            changes = `SELECT id, doc AS before, NULL::jsonb AS after, n AS ord FROM del${n}`;
            select.push(`(SELECT count(*) FROM del${n})::int AS deleted${n}`);
            break;
          }
          case "link":
            ctes.push(
              `w${n} AS (INSERT INTO ${t("edges")} (tenant, "from", type, "to", data) SELECT ` +
                `${T}, ${bind(op.edge.from)}, ${bind(op.edge.type)}, ${bind(op.edge.to)}, ` +
                `${
                  bind(op.edge.data === undefined ? null : JSON.stringify(op.edge.data))
                }::jsonb ` +
                `WHERE ${ok} ON CONFLICT (tenant, "from", type, "to") DO UPDATE SET data = ` +
                `EXCLUDED.data)`,
            );
            break;
          case "unlink":
            ctes.push(
              `w${n} AS (DELETE FROM ${t("edges")} WHERE ${ok} AND tenant = ${T} AND "from" = ${
                bind(op.edge.from)
              } AND type = ${bind(op.edge.type)} AND "to" = ${bind(op.edge.to)})`,
            );
            break;
        }
        seeds.push(seed);
        if (!changes || !("collection" in op)) continue;
        ctes.push(
          `changes${n} AS (${changes})`,
          ...lists.keep(
            op.collection,
            `SELECT ord AS n, id, after AS doc FROM changes${n}`,
            { fresh: op.op === "insert", as: `_${n}` },
          ),
        );
        select.push(
          `(SELECT jsonb_agg(jsonb_build_object('_id', id, 'before', before, 'after', after) ` +
            `ORDER BY ord) FROM changes${n}) AS changes${n}`,
        );
        if (!record) continue;
        const keys = (of: string, condition: string) =>
          `(SELECT coalesce(jsonb_agg(k ORDER BY k COLLATE "C"), '[]'::jsonb) FROM ` +
          `jsonb_object_keys(${of}) AS k(k) WHERE ${condition})`;
        const changed = keys("after", "before -> k IS DISTINCT FROM after -> k");
        const removed = keys("before", "NOT after ? k");
        const [after, before] = [unlogged("after", hidden, bind), unlogged("before", hidden, bind)];
        sources.push(
          `SELECT ${i} AS grp, row_number() OVER (ORDER BY ord) AS ord, ` +
            `gen_random_uuid()::text AS id, ${bind(op.collection)}::text || CASE WHEN before ` +
            `IS NULL THEN '.created' WHEN after IS NULL THEN '.deleted' ELSE '.updated' END ` +
            `AS type, CASE WHEN before IS NULL THEN jsonb_build_object('_id', id, 'doc', ${after}) ` +
            `WHEN after IS NULL THEN jsonb_build_object('_id', id, 'doc', ${before}) ELSE ` +
            `jsonb_build_object('_id', id, 'doc', ${after}, 'changed', ${changed}, 'removed', ` +
            `${removed}) END AS data, ${bind(c.cause ?? null)}::text AS cause, ` +
            `${bind(c.actor ? JSON.stringify(c.actor) : null)}::jsonb AS actor, NULL::jsonb AS ` +
            `usage, ${bind(at)}::text AS at FROM changes${n}`,
        );
      }
      const emits = unique(
        c.steps.flatMap((step, i) =>
          "emit" in step
            ? [{ ...stamped({ ...step.emit, id: step.emit.id ?? crypto.randomUUID() }, at), i }]
            : []
        ),
      );
      if (emits.length) {
        const values = emits.map((e) => `(${e.i}, 0, ${cells(e, bind)})`).join(", ");
        sources.push(`SELECT * FROM (VALUES ${values}) e(grp, ord, ${EVENT})`);
      }
      if (c.blobs.length) {
        const values = c.blobs.map((b) =>
          `(${bind(b.id)}::text, ${bind(b.data)}::bytea, ${bind(b.type ?? null)}::text)`
        );
        ctes.push(
          `b AS (INSERT INTO ${t("blobs")} (tenant, id, data, type) SELECT ${T}, v.id, v.data, ` +
            `v.type FROM (VALUES ${values.join(", ")}) v(id, data, type) WHERE ${ok} ON CONFLICT ` +
            `DO NOTHING)`,
        );
      }
      if (sources.length) {
        ctes.push(
          `ev AS (${
            appending(
              sources.join(" UNION ALL "),
              "x.grp, x.ord",
              take(alone ? "alone" : emits.length + recorded),
              ok,
            )
          } RETURNING seq, id, type, data, cause, actor, usage, at)`,
        );
        select.push(`(SELECT jsonb_agg(to_jsonb(ev) ORDER BY seq) FROM ev) AS events`);
      }
      const pos = saving(c.positions ?? {}, bind, ` WHERE ${ok}`);
      if (pos) ctes.push(pos);
      let row: Row;
      try {
        [row] = await run(writer, `WITH ${ctes.join(", ")} SELECT ${select.join(", ")}`, params);
      } catch (error) {
        // Whether its events went in may be unknown: what ran alone moves past what the log holds.
        if (alone && last !== undefined) last = Math.max(last, await load().catch(() => last!));
        // A duplicate _id fails the statement on the primary key.
        throw await conflict(error, inserted);
      }
      if (Number(row.epoch) !== owner) throw fenced(which, Number(row.epoch));
      const events = ((row.events ?? []) as Row[]).map(event);
      if (alone) numbered(events.map((e) => e.seq));
      const results = writes.map(({ write: op }, n) => {
        const matched = Number(row[`matched${n}`] ?? 0);
        const seed = seeds[n];
        return op.op === "update"
          ? (seed && !matched
            ? { matched: 0, modified: 0, upsertedId: seed._id }
            : { matched, modified: Number(row[`modified${n}`]) })
          : op.op === "replace"
          ? (seed && !matched ? { matched: 0, upsertedId: seed._id } : { matched })
          : op.op === "delete"
          ? Number(row[`deleted${n}`])
          : undefined;
      });
      const changes = writes.map((_, n) => (row[`changes${n}`] ?? []) as Change[]);
      return { results, events, changes };
    });
  };

  /**
   * Refuses maintenance SQL where it could reach what isn't this tenant's: a
   * schema other tenants share; on a server, a role that holds anything
   * beyond maintenance's grants, or as the store's own role, one that could
   * run server commands or reach its files; in PGlite, another schema's
   * tables (maintenance.ts). `db` is the connection it runs on.
   */
  const reachable = async (db: Session) => {
    if (pool.server) return await checked(db);
    if (await others(counted(committed), schema, tenant)) throw sharedSchema();
    await alone(db, schema);
  };
  /**
   * On a server, a connection of its own for one maintenance statement, as
   * the maintenance role (or the store's own), closed after, within the cap
   * (maintenance.ts).
   */
  const dedicated = async <R>(work: (db: Session) => Promise<R>): Promise<R> => {
    // A schema other tenants share comes first: no role would make SQL there theirs alone.
    if (await others(counted(committed), schema, tenant)) throw sharedSchema();
    const url = storeRole ? pool.url : options.maintenance?.url;
    if (!url) throw noRole();
    return await capped(async () => {
      const db = await connect(url);
      try {
        return await work(counted(db));
      } finally {
        await db.end();
      }
    });
  };
  /**
   * PGlite has one session, the store's: after maintenance SQL, it forgets
   * whatever that left on it (settings, session locks, prepared statements).
   */
  const discard = () => run(writer, "DISCARD ALL").then(() => {}, () => {});

  /**
   * A maintenance transaction on a server: alone, on a connection of its
   * own (closed after), fenced like any commit (the epoch, locked for share),
   * with its events, numbered as the store numbers them, in the same commit.
   */
  const maintained = <T>(owner: number, work: (tx: Transaction) => Promise<T>) =>
    dedicated(async (db) => {
      let inserting: [string, Doc][] = [];
      try {
        await reachable(db);
        await db.query("BEGIN");
        const [fence] = (await db.query(
          `SELECT value FROM ${t("meta")} WHERE tenant = ${T} AND key = 'epoch' FOR SHARE`,
        )).rows;
        if (Number(fence?.value) !== owner) throw fenced(which, Number(fence?.value));
        const emitted: Emission[] = [];
        const held: Held = { docs: [], blobs: [] };
        const scope = transaction(db, emitted, held, true);
        const result = await work(scope);
        inserting = [...held.docs];
        await scope.flush();
        const events = await record(db, committing(emitted), {});
        await db.query("COMMIT");
        return { result, events };
      } catch (error) {
        await db.query("ROLLBACK").catch(() => {});
        throw await conflict(error, inserting);
      }
    });

  /** Work in one transaction, with its events and positions, on the store's own connections. */
  const transacted = async <R>(
    owner: number,
    work: (tx: Transaction) => Promise<R>,
    options: NonNullable<Parameters<Store["transaction"]>[2]>,
  ): Promise<{ result: R; events: Event[] }> => {
    const positions = options.positions ?? {};
    if (options.maintenance) await reachable(counted(committed));
    // The database transaction opens with the command's first statement. A
    // command that only records events (an action's completion, say) needs
    // none: its events go in as one fenced statement, atomic on its own.
    const emitted: Emission[] = [];
    let open:
      | { tx: Promise<Session>; done: PromiseWithResolvers<void>; settled: Promise<void> }
      | undefined;
    const begin = () => {
      if (closed) throw new Error("This store is closed.");
      if (!open) {
        const ready = Promise.withResolvers<Session>();
        const done = Promise.withResolvers<void>();
        done.promise.catch(() => {});
        const settled = fencedly(owner, async (tx) => {
          ready.resolve(tx);
          await done.promise;
        });
        settled.catch((error) => ready.reject(error));
        ready.promise.catch(() => {});
        open = { tx: ready.promise, done, settled };
      }
      return open.tx;
    };
    const lazy: Session = {
      query: async (sql, params) => (await begin()).query(sql, params),
    };
    const held: Held = { docs: [], blobs: [] };
    // What the last statement inserts, to name a duplicate _id if it fails.
    let inserting: [string, Doc][] = [];
    try {
      const scope = transaction(lazy, emitted, held, options.maintenance ?? false);
      const result = await work(scope);
      const events = committing(emitted);
      const writes = events.length || Object.keys(positions).length ||
        held.docs.length || held.blobs.length;
      inserting = held.docs;
      // All but the last so many go first, in the database transaction.
      const first = events.length > MOST
        ? await record(await begin(), events.splice(0, events.length - MOST), {})
        : [];
      if (!open) {
        if (writes) return { result, events: await append(owner, events, positions, held) };
        // Nothing to write: still tell a fenced owner so.
        const [fence] = await run(
          writer,
          `SELECT value FROM ${t("meta")} WHERE tenant = ${T} AND key = 'epoch'`,
        );
        if (Number(fence?.value) !== owner) throw fenced(which, Number(fence?.value));
        return { result, events: [] };
      }
      const tx = await open.tx;
      const finish = (tx as { finish?: Finish }).finish;
      if (finish && writes) {
        // Ominipg 0.11.2+: the last statement and COMMIT go in one round trip.
        // It must carry no parameters, so its values are written as literals.
        const sql = final(events, positions, held);
        statements++;
        trace?.(sql);
        const { rows } = await finish.call(tx, sql);
        open.done.resolve();
        await open.settled;
        return {
          result,
          events: events.length
            ? [...first, ...committedEvents(events, rows as { id: string; seq: number }[])]
            : [],
        };
      }
      await scope.flush();
      const recorded = await record(tx, events, positions);
      open.done.resolve();
      await open.settled;
      statements++; // COMMIT
      return { result, events: [...first, ...recorded] };
    } catch (error) {
      if (open) {
        open.done.reject(error);
        await open.settled.catch(() => {});
      }
      throw await conflict(error, inserting);
    } finally {
      if (options.maintenance) await discard();
    }
  };

  return {
    ...reader(committed),
    command,
    // Alone: the writes before it end first.
    open: () =>
      gate(true, async () => {
        last = undefined;
        const [row] = await run(
          writer,
          `INSERT INTO ${t("meta")} (tenant, key, value) VALUES (${T}, 'epoch', 1) ON CONFLICT ` +
            `(tenant, key) DO UPDATE SET value = meta.value + 1 RETURNING value`,
        );
        // Then the log: whoever wrote last may have been another owner, who can't any more.
        last = await load();
        epoch = Number(row.value);
        lists.opened();
        await lists.settle(epoch);
        return { epoch };
      }),
    migrateActors: (owner, rewrite) =>
      gate(true, async () => {
        const key = constant(MARK);
        // Where the last start left off: what an owner wrote since (one of before, rolled back
        // to, included) is all there is to look at, a range of the tenant's events by seq.
        const [marked] = await run(
          writer,
          `SELECT value FROM ${t("meta")} WHERE tenant = ${T} AND key = ${key}`,
        );
        const [last] = await run(
          writer,
          `SELECT coalesce(max(seq), 0) AS top FROM ${t("events")} WHERE tenant = ${T}`,
        );
        const mark = Number(marked?.value ?? 0);
        const top = Number(last.top);
        // Fenced as a commit is: an owner that lost the store rewrites nothing more.
        const advance = (seq: number) =>
          fencedly(owner, (tx) =>
            run(
              tx,
              `INSERT INTO ${t("meta")} (tenant, key, value) VALUES (${T}, ${key}, $1::bigint) ` +
                `ON CONFLICT (tenant, key) DO UPDATE SET value = excluded.value`,
              [seq],
            ));
        const failed = `CASE WHEN type = 'processor.failed' THEN data -> 'actor' END`;
        let changed = 0;
        for (let after = mark; after < top;) {
          // A window of the tenant's events by seq at a time (its key's range): each statement
          // reads that much of the log at most, however few of its actors are of before, so none
          // runs long (a statement has a client's timeout). Of those, the ones whose actor (or a
          // failure's, for whom it was) is of before, with their sizes as stored: fetched so much
          // at a time, so the largest are never held together.
          const end = Math.min(after + WINDOW, top);
          const page = await run(
            writer,
            `SELECT seq, coalesce(pg_catalog.pg_column_size(actor), 0) + CASE WHEN type = ` +
              `'processor.failed' THEN coalesce(pg_catalog.pg_column_size(data), 0) ELSE 0 END ` +
              `AS size FROM ${t("events")} WHERE tenant = ${T} AND seq > $1 AND seq <= $2 AND ` +
              `(${stale("actor")} OR (type = 'processor.failed' AND ` +
              `${stale("data -> 'actor'")})) ORDER BY seq`,
            [after, end],
          );
          for (const seqs of chunks(page)) {
            const rows = await run(
              writer,
              `SELECT seq, actor, ${failed} AS failed FROM ${t("events")} WHERE tenant = ${T} ` +
                `AND seq IN (SELECT pg_catalog.jsonb_array_elements_text($1::jsonb)::bigint)`,
              [JSON.stringify(seqs)],
            );
            const updates = rows.flatMap((row) => {
              const actor = row.actor && typeof row.actor === "object"
                ? rewrite(row.actor as Actor)
                : undefined;
              const failure = row.failed && typeof row.failed === "object"
                ? rewrite(row.failed as Actor)
                : undefined;
              return actor || failure
                ? [{ seq: Number(row.seq), actor: actor ?? null, failed: failure ?? null }]
                : [];
            });
            if (!updates.length) continue;
            await fencedly(owner, (tx) =>
              run(
                tx,
                `UPDATE ${t("events")} e SET actor = coalesce(v.actor, e.actor), data = CASE ` +
                  `WHEN v.failed IS NULL THEN e.data ELSE pg_catalog.jsonb_set(e.data, ` +
                  `'{actor}', v.failed) END FROM pg_catalog.jsonb_to_recordset($1::jsonb) AS ` +
                  `v(seq bigint, actor jsonb, failed jsonb) WHERE e.tenant = ${T} AND ` +
                  `e.seq = v.seq`,
                [JSON.stringify(updates)],
              ));
            changed += updates.length;
          }
          after = end;
          await advance(after);
        }
        return changed;
      }),
    async positions() {
      const rows = await run(
        committed,
        `SELECT key, value FROM ${t("meta")} WHERE tenant = ${T} AND key LIKE 'position:%'`,
      );
      return Object.fromEntries(
        rows.map((row) => [String(row.key).slice("position:".length), Number(row.value)]),
      );
    },
    transaction: (owner, work, options = {}) =>
      !options.maintenance
        ? gate(false, () => transacted(owner, work, options))
        // The SQL it runs writes no entries of lists: they're made anew if it wrote documents.
        : gate(true, () =>
          lists.apart(
            owner,
            () => pool.server ? maintained(owner, work) : transacted(owner, work, options),
          )),
    indexPayloads() {
      if (closed) return Promise.reject(new Error("This store is closed."));
      return indexPayloads(pool, schema);
    },
    async index(collections) {
      /** Each index, by name: what it's on. */
      const wanted = new Map<string, string>();
      /** Those that hold a list, which the store keeps itself. */
      const holding: ListIndex[] = [];
      // What a read keeps to before an index's order: the fields before its last, and those that
      // are there in all it holds.
      const pinned = new Map<string, string>();
      const used = new Map([[`st_${hash(FIRST_USE)}`, FIRST_USE]]);
      // What was used up to a time (a plan's first day, long ago), whatever came since: beside
      // `events_usage`, which goes by when events came.
      const until = `ix_${hash(FIRST_USE)}`;
      wanted.set(
        until,
        `${t("events")} (tenant, (${FIRST_USE})) ` +
          `WHERE usage IS NOT NULL`,
      );
      for (const [collection, specs] of Object.entries(collections)) {
        const types = scalarsOf(specs);
        scalars.set(collection, types);
        plain.set(collection, specs.filter((spec) => !spec.fields.some((field) => field.list)));
        for (const spec of specs) {
          const some = spec.where && partial(spec.where.filter, postgres, types);
          const name = indexName(collection, spec.fields.map((f) => f.path), some);
          if (spec.fields.some((field) => field.list)) {
            holding.push({ ...spec, collection, name: name.replace("ix_", ENTRIES) });
            continue;
          }
          wanted.set(
            name,
            `${t("nodes")} (tenant, ` +
              `${spec.fields.map((f) => `${scalar(f.path, f.type)} NULLS FIRST`).join(", ")}) ` +
              `WHERE collection = ${literal(collection)}${some ? ` AND ${some}` : ""}`,
          );
          const kept = [
            ...spec.fields.slice(0, -1).map(({ path, type }) => scalar(path, type)),
            ...Object.entries(spec.where?.filter ?? {}).flatMap(([field, is]) =>
              Object.hasOwn(Object(is), "$exists") ? [held(field)] : []
            ),
          ];
          for (const of of kept) pinned.set(`st_${hash(of)}`, of);
        }
      }
      await lists.declare(holding, scalars);
      if (epoch !== undefined) await gate(true, () => lists.settle(epoch!));
      // A schema's indexes serve all its tenants: this process makes them once, and stores of
      // it starting together (a runtime per tenant) go by the one making them.
      const known = remembered(pool);
      const key = `${schema}\u0000indexes`;
      const signature = [...wanted.keys(), ...pinned.keys()].sort().join(",");
      if (known.get(key) === signature) return;
      const flights = making(pool);
      const flight = `${key}\u0000${signature}`;
      const already = flights.get(flight);
      if (already) return await already;
      const over = () => void flights.delete(flight);
      /** The schema's indexes on its nodes and events, each with whether it's valid. */
      const indexesOf = () =>
        run(
          writer,
          `SELECT c.relname AS name, x.indisvalid AS valid FROM pg_index x JOIN pg_class c ON ` +
            `c.oid = x.indexrelid JOIN pg_class r ON r.oid = x.indrelid JOIN pg_namespace n ON ` +
            `n.oid = c.relnamespace WHERE n.nspname = $1 AND r.relname IN ('nodes', 'events') AND ` +
            `c.relname LIKE 'ix\\_%'`,
          [schema],
        );
      const work = (async (): Promise<void | { rest(): Promise<void> }> => {
        /** What there is, and what's to make: what's missing, and what a build cut short left invalid. */
        const look = async () => {
          const found = await indexesOf();
          const existing = new Set(found.map((row) => String(row.name)));
          const valid = new Set(found.filter((row) => row.valid).map((row) => String(row.name)));
          const missing = [...wanted].filter(([name]) => !valid.has(name));
          const had = await countedFields(counted(writer), schema);
          const uncounted = [...pinned.keys(), ...used.keys()].some((name) => !had.includes(name));
          return { existing, missing, had, done: !missing.length && !uncounted };
        };
        const make = async (db: typeof writer, { existing, missing }: Looked, how = "") => {
          for (const [name, index] of missing) {
            try {
              await run(
                db,
                existing.has(name)
                  ? `REINDEX INDEX ${how} ${ident(schema)}.${ident(name)}`
                  : `CREATE INDEX ${how} IF NOT EXISTS ${ident(name)} ON ${index}`,
              );
            } catch (error) {
              // Another process sharing the schema made it at the same moment: Postgres says so
              // as a duplicate in its own catalog, not as "already exists". There now, it's made.
              const now = await indexesOf();
              if (!now.some((row) => String(row.name) === name && row.valid)) throw error;
            }
          }
          await countFields(db, schema, "nodes", pinned);
          await countFields(db, schema, "events", used);
        };
        type Looked = Awaited<ReturnType<typeof look>>;
        /** What's no longer declared goes, and the schema is known to have these. */
        const tidied = async (first: Looked) => {
          // Indexes no longer declared go, from a schema of its own: tenants sharing one may run
          // other versions of the app, which still declare them.
          const stale = [...first.existing].filter((name) => !wanted.has(name));
          const uncounted = first.had.filter((name) => !pinned.has(name) && !used.has(name));
          const dropped = (await entryTables(counted(writer), schema))
            .filter((name) => !lists.named(name));
          if (
            stale.length + uncounted.length + dropped.length &&
            !(await others(counted(writer), schema, tenant))
          ) {
            for (const name of dropped) await run(writer, `DROP TABLE IF EXISTS ${t(name)}`);
            for (const name of stale) {
              await run(writer, `DROP INDEX IF EXISTS ${ident(schema)}.${ident(name)}`);
            }
            for (const name of uncounted) {
              await run(writer, `DROP STATISTICS IF EXISTS ${ident(schema)}.${ident(name)}`);
            }
          }
          known.set(key, signature);
        };
        const first = await look();
        if (!first.done) {
          // The little a new app starts with (which upgrades it needs none of) is indexed at once.
          const [{ grown }] = await run(
            writer,
            `SELECT EXISTS (SELECT 1 FROM ${t("nodes")} OFFSET 1000) AS grown`,
          );
          if (grown) {
            // Over what's there already it may take minutes: every tenant works on meanwhile (but
            // on PGlite, one engine), and the first to open starts it.
            const slowly = () =>
              pool.slowly(async (db) => {
                // One process at a time, the others then finding it done. Each tries: one that
                // waits on a lock holds up the index being made, which waits for it.
                const lock = [`indexes:${schema}`];
                const tried = "SELECT pg_try_advisory_lock(hashtext($1)) AS mine";
                while (!(await run(db, tried, lock))[0].mine) {
                  await new Promise((resolve) => setTimeout(resolve, 200));
                }
                try {
                  const looked = await look();
                  if (!looked.done) await make(db, looked, "CONCURRENTLY");
                } finally {
                  await run(db, "SELECT pg_advisory_unlock(hashtext($1))", lock);
                }
              }).then(() => tidied(first));
            let made: Promise<void> | undefined;
            if (pool.server) return { rest: () => made ??= slowly().finally(over) };
            return await slowly();
          }
          await make(writer, first);
        }
        await tidied(first);
      })();
      flights.set(flight, work);
      // While some are still to make, each store that asks is told of them.
      work.then((left) => left || over(), over);
      return await work;
    },
    /**
     * One view per collection for the schema, showing the rows of one tenant:
     * the session's `runtime.tenant` setting, else "" (a schema's only
     * tenant), so `SELECT * FROM message` reads as before. A view can't keep
     * a tenant from the tables beside it, so the views are for reading, not
     * a boundary. One set serves every tenant (not a set each, which would
     * grow the catalog with the tenants), and it changes only when a
     * collection's fields do.
     */
    async describe(collections) {
      const views = Object.entries(collections)
        .filter(([name]) => !(TABLES as readonly string[]).includes(name))
        .map(([name, def]) => {
          const fields = Object.keys(
            (def as { properties?: Record<string, unknown> }).properties ?? {},
          ).filter((field) => field !== "_id");
          const columns = fields.map((field) => `doc ->> ${literal(field)} AS ${ident(field)}`);
          const sql = `SELECT ${["id AS _id", ...columns].join(", ")} FROM ${t("nodes")} ` +
            `WHERE tenant = coalesce(current_setting('runtime.tenant', true), '') AND ` +
            `collection = ${literal(name)} ORDER BY n`;
          return { name, sql, note: `runtime ${hash(sql)}` };
        });
      const known = remembered(pool);
      const key = `${schema}\u0000views`;
      const signature = views.map((view) => `${view.name}:${view.note}`).join(",");
      if (known.get(key) === signature) return;
      /** The views not as described: missing, or another definition. A table's name is skipped. */
      const stale = async (db: Session) => {
        const { rows } = await db.query(
          `SELECT c.relname AS name, c.relkind AS kind, obj_description(c.oid, 'pg_class') AS ` +
            `note FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace WHERE ` +
            `s.nspname = $1 AND c.relname = ANY($2::text[])`,
          [schema, views.map((view) => view.name)],
        );
        const found = new Map(rows.map((row) => [String(row.name), row]));
        return views.filter((view) => {
          const it = found.get(view.name);
          return !it || (it.kind === "v" && it.note !== view.note);
        });
      };
      if ((await stale(counted(committed))).length) {
        await writer.transaction(async (tx: Session) => {
          await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            `runtime:${schema}:views`,
          ]);
          for (const view of await stale(tx)) {
            const name = t(ident(view.name));
            await tx.query(`DROP VIEW IF EXISTS ${name}`);
            await tx.query(`CREATE VIEW ${name} AS ${view.sql}`);
            await tx.query(`COMMENT ON VIEW ${name} IS ${literal(view.note)}`);
          }
        });
      }
      known.set(key, signature);
    },
    /**
     * One read-only statement: on a server on a connection of its own, as
     * the maintenance role, in a read-only transaction, closed after; in
     * PGlite on the store's session, which forgets it after. Always rolled
     * back. A query a cursor holds is fetched until its limit, or until its
     * rows pass `bytes` (the one that passes them included).
     */
    async inspect(sql, params = [], asked = {}) {
      const { text, keyword } = statement(sql, "postgres", "read");
      const { limit, bytes } = asked;
      const read = async (db: Session) => {
        await db.query(`SELECT ${scoped(asked.timeout)}`);
        if ((limit === undefined && bytes === undefined) || !CURSORS.has(keyword)) {
          return upTo((await db.query(text, params)).rows, limit, bytes);
        }
        // A cursor fetches only what's asked for, however many rows the query has.
        await db.query(`DECLARE runtime_inspect NO SCROLL CURSOR FOR ${text}`, params);
        const rows: Inspected = [];
        let used = 0;
        for (;;) {
          // One row first, then as many as the bytes left look to hold (rows weigh alike, mostly).
          const room = bytes === undefined
            ? 100
            : !rows.length
            ? 1
            : Math.max(1, Math.floor((bytes - used) / (used / rows.length)));
          const left = Math.min(
            100,
            room,
            limit === undefined ? 100 : Math.floor(limit) - rows.length,
          );
          if (left <= 0) return rows;
          const batch = (await db.query(`FETCH FORWARD ${left} FROM runtime_inspect`)).rows;
          for (const row of batch) {
            used += weight(row);
            // A row past the bytes isn't kept: the read says it stopped there.
            if (bytes !== undefined && used > bytes) {
              return Object.assign(rows, { cut: true as const });
            }
            rows.push(row);
          }
          if (batch.length < left) return rows;
        }
      };
      try {
        if (pool.server) {
          return await dedicated(async (db) => {
            try {
              await reachable(db);
              await db.query("BEGIN READ ONLY");
              return await read(db);
            } finally {
              await db.query("ROLLBACK").catch(() => {});
            }
          });
        }
        await reachable(counted(committed));
        let rows: Inspected = [];
        try {
          await committed.transaction(async (tx: Session) => {
            rows = await read(tx);
            // Rolled back: whatever it set (a setting, for the session) goes with it.
            throw READ;
          }, { readOnly: true });
        } catch (error) {
          if (error !== READ) throw error;
        } finally {
          await discard();
        }
        return rows;
      } catch (error) {
        throw refused(error);
      }
    },
    roundTrips: () => statements,
    close,
    /**
     * Deletes everything this store holds, then closes: a tenant gone for
     * good. Its schema goes with it when no other tenant is in it.
     */
    async drop() {
      if (await others(counted(writer), schema, tenant)) {
        await dropTenant({ pool, schema, tenant });
      } else {
        await run(writer, `DROP SCHEMA IF EXISTS ${ident(schema)} CASCADE`);
        forget(pool, schema);
      }
      await close();
    },
  };
}
