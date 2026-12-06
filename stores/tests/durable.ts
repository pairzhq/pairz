/**
 * A Durable Object's storage, emulated on the runtime's own SQLite, for
 * tests on Deno, Node and Bun (workerd itself runs in the Workers smoke,
 * examples/workers): its SQL as workerd answers it (BEGIN, SAVEPOINT and
 * the tuning pragmas refused, 100 bound parameters at most, BLOBs back as
 * `ArrayBuffer`, BigInt not bound, several statements in one `exec`), its
 * transactions (`transaction(closure)`, rolled back on a throw), its
 * key-values and its alarm.
 */
import type { SqliteDatabase } from "../sql/sqlite/mod.ts";

const BUN_SQLITE = "bun:sqlite";
const NODE_SQLITE = "node:sqlite";

/** What workerd refuses in SQL: transactions' statements, and pragmas that tune the connection. */
const REFUSED = /^\s*(BEGIN|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE)\b/i;
const UNAUTHORIZED =
  /^\s*PRAGMA\s+(journal_mode|busy_timeout|synchronous|cache_size|mmap_size|query_only)\b/i;

export type EmulatedStorage = Awaited<ReturnType<typeof durableStorage>>;

/** A Durable Object's storage on a SQLite file (`path`): the same file is the same object's. */
export async function durableStorage(path: string) {
  const db: SqliteDatabase = "Bun" in globalThis
    ? new (await import(BUN_SQLITE)).Database(path, { create: true })
    : new (await import(NODE_SQLITE)).DatabaseSync(path);
  db.exec("CREATE TABLE IF NOT EXISTS _kv (key TEXT PRIMARY KEY, value TEXT) STRICT");
  let alarm: number | null = null;
  const alarms: (number | null)[] = [];
  const statements = (query: string) => query.split(";").filter((part) => part.trim());
  const check = (query: string) => {
    for (const part of statements(query)) {
      if (REFUSED.test(part)) {
        throw new Error("To execute a transaction, please use the state.storage.transaction() API");
      }
      if (UNAUTHORIZED.test(part)) throw new Error("not authorized: SQLITE_AUTH");
    }
  };
  const cursor = (rows: Record<string, unknown>[]) => ({
    toArray: () => rows,
    one: () => {
      if (rows.length !== 1) throw new Error(`Expected exactly one result from SQL query`);
      return rows[0];
    },
  });
  return {
    sql: {
      exec(query: string, ...bindings: unknown[]) {
        check(query);
        if (bindings.length > 100) throw new Error("too many SQL variables: SQLITE_ERROR");
        if (bindings.some((b) => typeof b === "bigint")) {
          throw new TypeError("Cannot convert a BigInt value to a number");
        }
        if (statements(query).length > 1) {
          db.exec(query);
          return cursor([]);
        }
        const rows = db.prepare(query).all(...(bindings as never[])) as Record<string, unknown>[];
        for (const row of rows) {
          for (const [key, value] of Object.entries(row)) {
            if (value instanceof Uint8Array) row[key] = value.slice().buffer;
          }
        }
        return cursor(rows);
      },
    },
    async transaction<T>(closure: () => Promise<T>): Promise<T> {
      db.exec("BEGIN IMMEDIATE");
      try {
        const done = await closure();
        db.exec("COMMIT");
        return done;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    get<T = unknown>(key: string): Promise<T | undefined> {
      const row = db.prepare("SELECT value FROM _kv WHERE key = ?").get(key) as
        | { value: string }
        | undefined;
      return Promise.resolve(row ? JSON.parse(row.value) as T : undefined);
    },
    put(key: string, value: unknown): Promise<void> {
      db.prepare("INSERT OR REPLACE INTO _kv (key, value) VALUES (?, ?)").run(
        key,
        JSON.stringify(value),
      );
      return Promise.resolve();
    },
    getAlarm: () => Promise.resolve(alarm),
    setAlarm(at: number): Promise<void> {
      alarms.push(alarm = at);
      return Promise.resolve();
    },
    deleteAlarm(): Promise<void> {
      alarms.push(alarm = null);
      return Promise.resolve();
    },
    /** Every alarm set or deleted, in order (tests read it). */
    alarms,
    close: () => db.close(),
  };
}
