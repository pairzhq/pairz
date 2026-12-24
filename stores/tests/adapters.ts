/**
 * Every storage adapter, as the conformance tests open them: the in-memory
 * reference, SQLite (on a file, with transactions of its own, on a Durable
 * Object's storage) and PostgreSQL (PGlite, and a server when
 * `PAIRZ_TEST_POSTGRES_URL` names one), alone in a schema and beside another
 * tenant.
 */
import type { Store } from "../../runtime/store.ts";
import { memoryStore } from "../memory/mod.ts";
import { type SqliteDatabase, sqliteStore } from "../sql/sqlite/mod.ts";
import { durableStore } from "../sql/sqlite/durable.ts";
import { durableStorage } from "./durable.ts";
import { postgresStore } from "../sql/postgres/mod.ts";
import { env, tempFile, temporary } from "../../testing/mod.ts";
import { pooled } from "./pooled.ts";

/** A SQLite file's path, new each time. */
export const temp = () => tempFile(".sqlite");

/** A PostgreSQL server to test on, when there's one. */
export const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** A fresh schema per store, so tests sharing one database never meet. */
export const schema = () => `t_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

export const adapters: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: temp() }),
  // A database that refuses BEGIN and COMMIT and brings its own transactions (a Durable Object's).
  "sqlite, its own transactions": () => sqliteStore({ path: temp(), open: ownTransactions }),
  // A Durable Object's storage, as workerd answers its SQL (emulated: see durable.ts).
  "durable object": async () => await durableStore(await durableStorage(temp())),
  pglite: () => postgresStore({ url: ":memory:" }),
  // A tenant of a schema it shares with another, which must never show.
  "pglite tenant": () => pooled(":memory:"),
  ...(POSTGRES
    ? {
      postgres: () => temporary(postgresStore({ url: POSTGRES, schema: schema() })),
      "postgres tenant": () => pooled(POSTGRES),
    }
    : {}),
};

// Not literal, so no checker or bundler tries to resolve the one this runtime lacks.
const BUN_SQLITE = "bun:sqlite";
const NODE_SQLITE = "node:sqlite";

/**
 * A database as a Durable Object's SQL is: BEGIN, COMMIT, ROLLBACK and SAVEPOINT refused, a
 * `transaction` of its own (here, BEGIN IMMEDIATE beneath, which the store never runs itself), and
 * 100 parameters a statement at most.
 */
async function ownTransactions(path: string): Promise<SqliteDatabase> {
  const db: SqliteDatabase = "Bun" in globalThis
    ? new (await import(BUN_SQLITE)).Database(path, { create: true })
    : new (await import(NODE_SQLITE)).DatabaseSync(path);
  const refused = /^\s*(BEGIN|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE)\b/i;
  return {
    exec: (sql) => {
      if (refused.test(sql)) throw new Error(`refused here: ${sql}`);
      return db.exec(sql);
    },
    // A statement takes 100 parameters at most.
    prepare: (sql) => {
      const statement = db.prepare(sql);
      const capped = <A extends unknown[], R>(f: (...params: A) => R) => (...params: A) => {
        if (params.length > 100) throw new Error("too many SQL variables");
        return f.apply(statement, params);
      };
      return {
        all: capped(statement.all),
        get: capped(statement.get),
        run: capped(statement.run),
      };
    },
    close: () => db.close(),
    function: db.function?.bind(db),
    async withTransaction(work) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const done = await work();
        db.exec("COMMIT");
        return done;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
