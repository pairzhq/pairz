/**
 * The SQLite store on a Durable Object's own database (`ctx.storage.sql`):
 * a unit's store when its owner is the object (`pairz/workers`). The object
 * is the one writer the store needs, everywhere at once: workerd runs one
 * instance of it, so nothing else opens its storage (`fenceCheck: false`).
 *
 * What differs from a file, and how it's met here:
 *
 * - **Transactions are the object's** (`storage.transaction`): its SQL
 *   refuses BEGIN, COMMIT and SAVEPOINT. The store runs every transaction
 *   through `withTransaction`, which commits, or rolls back on a throw,
 *   across awaits.
 * - **The object sets its own journal, cache and locks**, and refuses the
 *   pragmas that would (SQLITE_AUTH): the store's tuning at connect is left
 *   out. `PRAGMA query_only` isn't, so a maintenance read (`inspect`), which
 *   needs it, is refused here rather than run unguarded.
 * - **One database, not two connections.** The store's reads and its
 *   writer are the same database: a read made while a transaction is open
 *   across an await that isn't the store's (a call out) sees what it wrote
 *   so far. A transaction that awaits only the store runs at once.
 * - BLOBs come back as `ArrayBuffer`, and BigInt isn't bound: both are made
 *   what the store reads and binds.
 * - A row or a BLOB holds 2 MB at most on Cloudflare (Miniflare doesn't
 *   say): put blobs in a bucket (`pairz/blobs/r2`), not in the store.
 */
import type { Store } from "../../../runtime/store.ts";
import { type SqliteDatabase, sqliteStore } from "./mod.ts";

type Value = null | number | bigint | string | Uint8Array;

/** What the store uses of a Durable Object's storage: its SQL, and its transactions. */
export type DurableSql = {
  sql: {
    exec(query: string, ...bindings: unknown[]): {
      toArray(): Record<string, unknown>[];
      one(): Record<string, unknown>;
    };
  };
  transaction<T>(closure: () => Promise<T>): Promise<T>;
};

/** The store's tuning at connect, which a Durable Object sets itself and refuses. */
const TUNING = /^\s*PRAGMA\s+(journal_mode|busy_timeout|synchronous|cache_size|mmap_size)\b/i;

/** A row as the store reads it: BLOBs as bytes. */
const rowOf = (row: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof ArrayBuffer) row[key] = new Uint8Array(value);
  }
  return row;
};

/** Values as the object binds them: BigInt as a number. */
const bound = (params: Value[]) => params.map((p) => (typeof p === "bigint" ? Number(p) : p));

/** A Durable Object's SQL as the store's `SqliteDatabase`: one database, the object's transactions. */
export function durableDatabase(storage: DurableSql): SqliteDatabase {
  const { sql } = storage;
  const exec = (text: string, params: Value[] = []) => sql.exec(text, ...bound(params));
  return {
    exec(text) {
      const kept = TUNING.test(text)
        ? text.split(";").filter((part) => part.trim() && !TUNING.test(part)).join(";")
        : text;
      if (kept.trim()) exec(kept).toArray();
    },
    prepare: (text) => ({
      all: (...params) => exec(text, params).toArray().map(rowOf),
      get: (...params) => {
        const [first] = exec(text, params).toArray();
        return first ? rowOf(first) : undefined;
      },
      run: (...params) => {
        exec(text, params).toArray();
        const done = sql.exec("SELECT changes() AS c, last_insert_rowid() AS r").one();
        return { changes: Number(done.c), lastInsertRowid: Number(done.r) };
      },
    }),
    close() {},
    withTransaction: (work) => storage.transaction(work),
  };
}

/** The SQLite store on a Durable Object's storage (`ctx.storage`). */
export async function durableStore(storage: DurableSql): Promise<Store> {
  return await sqliteStore({ path: "durable-object", open: () => durableDatabase(storage) });
}
