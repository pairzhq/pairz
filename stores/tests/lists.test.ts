/**
 * Indexes that hold a list (`{ fields: ["in", "at"] }`, `in` a list of
 * strings): reads through one answer as the reference does, which reads every
 * document, whatever wrote them: and they're made over what's there, by an
 * older release, by a copy of an org's rows, or by maintenance SQL.
 */
import { assert, assertEquals } from "@std/assert";
import type {
  Doc,
  Filter,
  FindOptions,
  IndexSpec,
  Store,
  Transaction,
  Update,
} from "../../runtime/store.ts";
import type { WriteOp } from "../../runtime/ops.ts";
import { sqliteStore } from "../sql/sqlite/mod.ts";
import {
  copyTenant,
  dropTenant,
  exportTenant,
  postgresPool,
  postgresStore,
} from "../sql/postgres/mod.ts";
import { memoryStore } from "../memory/mod.ts";
import { test } from "../../testing/mod.ts";
import { adapters, POSTGRES, schema, temp } from "./adapters.ts";
import { maintainer } from "./maintainer.ts";

const field = (path: string, type: "string" | "number" | "boolean" = "string") => ({ path, type });
const list = (path: string) => ({ ...field(path), list: true as const });

/** A list first, after a field that's one value, with one between it and the order, of some. */
const INDEXES: IndexSpec[] = [
  { fields: [list("in"), field("at")] },
  { fields: [field("board"), list("in"), field("n", "number")] },
  { fields: [list("in"), field("done", "boolean"), field("at")] },
  {
    fields: [list("in"), field("n", "number")],
    where: { filter: { done: true }, fields: [field("done", "boolean")] },
  },
  { fields: [field("board"), field("n", "number")] },
];

const SPACES = ["alpha", "beta", "gamma", "*", "-", "-alpha"];

/** Numbers that look random, the same each time. */
const dice = (seed = 3) => (sides: number) =>
  Math.floor((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31 * sides);

/** A document with a list of none to five, the same value twice at times, or none at all. */
const made = (roll: (sides: number) => number, i: number): Doc => ({
  _id: `d${i}`,
  ...(roll(12) ? { in: Array.from({ length: roll(6) }, () => SPACES[roll(6)]) } : {}),
  ...(roll(9) ? { at: `t${roll(12)}` } : {}),
  board: `b${roll(3)}`,
  n: roll(6),
  done: roll(2) === 1,
});

const FILTERS: Filter[] = [
  { in: "alpha" },
  { in: { $in: ["alpha", "*"] } },
  { in: { $in: ["alpha", "*"], $ne: "-alpha" } },
  { in: { $in: ["alpha", "*"], $nin: ["-alpha", "-"] } },
  { in: { $in: ["alpha", "beta", "gamma", "*", "nobody"] } },
  { in: { $in: [] } },
  { in: { $in: ["alpha", null] } },
  { in: null },
  { in: ["alpha"] },
  { in: { $ne: "alpha" } },
  { in: { $nin: ["alpha", "beta"] } },
  { in: { $not: { $in: ["alpha"] } } },
  { in: { $regex: "^al" } },
  { in: { $in: ["alpha", "*"], $elemMatch: { $regex: "^-", $ne: "-" } } },
  { in: { $exists: true }, done: true },
  { "in.1": { $exists: true } },
  { in: "alpha", "in.1": "beta" },
  { in: "alpha", board: "b1" },
  { $and: [{ board: "b1" }, { in: { $in: ["alpha", "*"] } }] },
  { $and: [{ in: { $in: ["alpha", "*", "beta"] } }, { in: "beta" }], board: { $in: ["b0", "b2"] } },
  { in: { $in: ["alpha", "*"] }, done: true },
  { in: { $in: ["alpha", "*"] }, done: { $ne: true } },
  { in: { $in: ["alpha", "*"] }, at: { $lt: "t7" } },
  { in: "*", at: { $gte: "t2", $lt: "t7" }, n: { $nin: [1, 2] } },
  { in: { $in: ["beta", "*"] }, at: null },
  { $or: [{ in: { $in: ["alpha"] } }, { in: "*", done: true }] },
  { $or: [{ in: "alpha" }, { board: "b1" }] },
  { in: "alpha", _id: { $in: ["d1", "d2", "d3", "d4"] } },
  { $nor: [{ in: "alpha" }] },
];

const PAGES: FindOptions[] = [
  {},
  { limit: 5 },
  { sort: { at: -1 } },
  { sort: { at: -1 }, limit: 7 },
  { sort: { at: 1 }, limit: 7, skip: 5 },
  { sort: { at: -1 }, limit: 300, skip: 40 },
  { sort: { n: 1 }, limit: 9 },
  { sort: { n: -1, at: 1 }, limit: 9 },
];

const ids = (docs: Doc[]) => docs.map((doc) => doc._id);

/** That a store answers all of them as the reference does. */
async function agrees(store: Store, reference: Store, when: string) {
  for (const filter of FILTERS) {
    for (const options of PAGES) {
      assertEquals(
        ids(await store.find("things", filter, options)),
        ids(await reference.find("things", filter, options)),
        `${when}: ${JSON.stringify([filter, options])}`,
      );
    }
    assertEquals(
      await store.count("things", filter),
      await reference.count("things", filter),
      `${when}: how many ${JSON.stringify(filter)}`,
    );
  }
}

/** A store and the reference, which has no index, written alike. */
async function both(store: Store) {
  const reference = memoryStore();
  const { epoch } = await store.open();
  const { epoch: other } = await reference.open();
  return {
    reference,
    epoch,
    write: async (work: (tx: Transaction) => Promise<unknown>) => {
      await reference.transaction(other, work);
      await store.transaction(epoch, work);
    },
    /** As the owner writes most things: in one command, where the store runs it so. */
    command: async (write: WriteOp) => {
      const run = store.command?.(epoch, { steps: [{ write, record: true }], blobs: [] });
      const one = async (tx: Transaction) => {
        if (write.op === "insert") {
          await tx.insert(write.collection, write.docs, { ifAbsent: true });
        }
        if (write.op === "update") {
          await tx.update(write.collection, write.filter, write.update as Update, write.options);
        }
        if (write.op === "replace") {
          await tx.replace(write.collection, write.filter, write.doc, write.options);
        }
        if (write.op === "delete") await tx.delete(write.collection, write.filter, write.options);
      };
      await reference.transaction(other, one);
      if (run) await run;
      else await store.transaction(epoch, one);
    },
  };
}

/** Writes of every kind, one after another. */
async function churn(
  { write, command }: Awaited<ReturnType<typeof both>>,
  roll: (sides: number) => number,
  rounds: number,
  as = "",
) {
  for (let round = 0; round < rounds; round++) {
    const doc = made(roll, roll(150));
    const { _id, ...fields } = doc;
    const kind = round % 11;
    if (kind === 0) await write((tx) => tx.update("things", { _id }, { $set: fields }));
    if (kind === 1) await write((tx) => tx.replace("things", { _id }, fields, { upsert: true }));
    if (kind === 2) await write((tx) => tx.delete("things", { _id }));
    if (kind === 3) {
      const docs = [doc, made(roll, 150 + roll(9)), made(roll, 999)];
      await write((tx) => tx.rewrite("things", docs));
    }
    if (kind === 4) {
      await write((tx) =>
        tx.update("things", { in: "alpha", n: { $gt: 3 } }, { $addToSet: { in: "beta" } }, {
          many: true,
        })
      );
    }
    // What only JavaScript applies, in PostgreSQL too.
    if (kind === 5) {
      await write((tx) =>
        tx.update("things", { in: "gamma" }, { $min: { n: 1 }, $set: { in: ["beta", "*"] } }, {
          many: true,
        })
      );
    }
    // Several in one commit, one of them beside others held back.
    if (kind === 6) {
      await write(async (tx) => {
        await tx.insert("others", [{ _id: `o${as}${round}`, in: ["alpha"] }]);
        await tx.update("things", { _id }, { $set: { in: ["alpha", "beta"] } }, { upsert: true });
        await tx.insert("things", [{ ...doc, _id: `late${as}${round}` }]);
      });
    }
    if (kind === 7) {
      await command({
        op: "update",
        collection: "things",
        filter: { _id },
        update: { $set: fields },
        options: { upsert: true },
      });
    }
    if (kind === 8) {
      await command({
        op: "replace",
        collection: "things",
        filter: { _id },
        doc: fields,
        options: {},
      });
    }
    if (kind === 9) {
      await command({
        op: "delete",
        collection: "things",
        filter: { in: "-alpha", n: 1 },
        options: { many: true },
      });
    }
    if (kind === 10) {
      await command({
        op: "insert",
        collection: "things",
        docs: [{ ...doc, _id: `new${as}${round}` }],
        ifAbsent: true,
      });
    }
  }
}

for (const [name, make] of Object.entries(adapters)) {
  test(`${name}: reads through an index that holds a list answer like the reference`, async () => {
    const store = await make();
    await store.index?.({ things: INDEXES, others: INDEXES.slice(0, 1) });
    const pair = await both(store);
    const roll = dice();
    const docs = Array.from({ length: 150 }, (_, i) => made(roll, i));
    await pair.write((tx) => tx.insert("things", docs));
    await agrees(store, pair.reference, "as inserted");
    await churn(pair, roll, 66);
    await agrees(store, pair.reference, "after writes of every kind");
    // What a transaction reads is as it left it so far.
    await pair.write(async (tx) => {
      await tx.update("things", { board: "b1" }, { $set: { in: ["alpha"] } }, { many: true });
      const found = await tx.find("things", { in: "alpha", board: "b1" }, { sort: { n: 1 } });
      assertEquals(found.length, await tx.count("things", { board: "b1" }));
    });
    await pair.write((tx) => tx.clear("things"));
    assertEquals(await store.find("things", { in: "alpha" }, { sort: { at: 1 }, limit: 5 }), []);
    await pair.write((tx) => tx.insert("things", docs.slice(0, 20)));
    await agrees(store, pair.reference, "after it's emptied");
    await store.close();
  });

  test(`${name}: an index that holds a list is made over the documents there`, async () => {
    const store = await make();
    const pair = await both(store);
    const roll = dice(8);
    const docs = Array.from({ length: 150 }, (_, i) => made(roll, i));
    await pair.write((tx) => tx.insert("things", docs));
    await store.index?.({ things: INDEXES.slice(0, 2) });
    await agrees(store, pair.reference, "as it's made");
    await churn(pair, roll, 22);
    // Another is declared, and one goes: what was written since is in the new one too.
    await store.index?.({ things: INDEXES.slice(1) });
    await churn(pair, roll, 11, "again");
    await agrees(store, pair.reference, "as others are declared");
    await store.close();
  });
}

/** Stores opened one after another on the same database, as an app's starts are. */
const reopened: Record<string, () => { open: () => Promise<Store>; done?: () => Promise<void> }> = {
  sqlite: () => {
    const path = temp();
    return { open: () => sqliteStore({ path }) };
  },
  pglite: () => {
    const pool = postgresPool({ url: ":memory:" });
    return {
      open: async () => await postgresStore({ pool: await pool }),
      done: async () => await (await pool).close(),
    };
  },
};

for (const [name, database] of Object.entries(reopened)) {
  test(`${name}: entries are kept from one start to the next, and made again if they weren't`, async () => {
    const { open, done } = database();
    const things = { things: INDEXES.slice(0, 1) };
    const latest = async (store: Store) =>
      ids(await store.find("things", { in: "alpha" }, { sort: { at: -1 }, limit: 3 }));
    const insert = (store: Store, epoch: number, _id: string, at: string) =>
      store.transaction(epoch, (tx) => tx.insert("things", [{ _id, in: ["alpha", "*"], at }]));
    const first = await open();
    const one = (await first.open()).epoch;
    await first.index!(things);
    await insert(first, one, "a", "t1");
    // The next start finds them as they were left.
    const second = await open();
    const two = (await second.open()).epoch;
    await second.index!(things);
    assertEquals(await latest(second), ["a"]);
    await insert(second, two, "b", "t2");
    // One that doesn't keep them: an older release, or one before the index was declared.
    const older = await open();
    const three = (await older.open()).epoch;
    await insert(older, three, "c", "t3");
    await older.transaction(three, (tx) => tx.delete("things", { _id: "a" }));
    const back = await open();
    await back.open();
    await back.index!(things);
    assertEquals(await latest(back), ["c", "b"]);
    await back.close();
    await done?.();
  });

  test(`${name}: what maintenance SQL writes is found through an index that holds a list`, async () => {
    const { open, done } = database();
    const store = await open();
    const { epoch } = await store.open();
    await store.index!({ things: INDEXES.slice(0, 1) });
    const docs = ["a", "b", "c"].map((_id, i) => ({ _id, in: ["alpha"], at: `t${i}` }));
    await store.transaction(epoch, (tx) => tx.insert("things", docs));
    const run = (sql: string) =>
      store.transaction(epoch, (tx) => tx.execute!(sql), { maintenance: true });
    const latest = async (space: string) =>
      ids(await store.find("things", { in: space }, { sort: { at: -1 }, limit: 5 }));
    const { result } = await run("DELETE FROM nodes WHERE id = 'c'");
    // It counts what it changed, not what the index did.
    assertEquals(result.changed, 1);
    await run(`UPDATE nodes SET doc = '{"_id": "b", "in": ["beta"], "at": "t9"}' WHERE id = 'b'`);
    assertEquals(await latest("alpha"), ["a"]);
    assertEquals(await latest("beta"), ["b"]);
    // And what's written after is kept.
    await store.transaction(epoch, (tx) => tx.insert("things", [{ ...docs[2], _id: "d" }]));
    assertEquals(await latest("alpha"), ["d", "a"]);
    await store.close();
    await done?.();
  });
}

if (POSTGRES) {
  const url = POSTGRES;
  test("postgres: a maintenance role of its own writes documents, and the store their entries", async () => {
    const role = await maintainer(url);
    if (!role) return console.warn("Skipped: the test database's role can't make roles.");
    const name = schema();
    const store = await postgresStore({
      url,
      schema: name,
      maintenance: { url: role.url },
    });
    try {
      const { epoch } = await store.open();
      await store.index({ things: INDEXES.slice(0, 1) });
      await role.grant(name);
      await store.transaction(epoch, (tx) =>
        tx.insert("things", [
          { _id: "a", in: ["alpha"], at: "t1" },
          { _id: "b", in: ["alpha"], at: "t2" },
        ]));
      await store.transaction(
        epoch,
        (tx) => tx.execute!("DELETE FROM nodes WHERE id = 'b'"),
        { maintenance: true },
      );
      assertEquals(
        ids(await store.find("things", { in: "alpha" }, { sort: { at: -1 }, limit: 5 })),
        ["a"],
      );
      assertEquals(await store.inspect("SELECT id FROM nodes"), [{ id: "a" }]);
    } finally {
      await store.drop();
      await role.drop();
    }
  });
}

test("pglite: an owner whose entries were kept makes none of them again", async () => {
  const pool = await postgresPool({ url: ":memory:" });
  const asked: string[] = [];
  const open = async () => {
    asked.length = 0;
    const store = await postgresStore({ pool, trace: (sql) => asked.push(sql) });
    await store.open();
    await store.index({ things: INDEXES.slice(0, 1) });
    return asked.filter((sql) => sql.includes("WITH page AS")).length;
  };
  assertEquals([await open(), await open()], [1, 0]);
  await pool.close();
});

test("pglite: very many documents get their entries a page at a time", async () => {
  const store = await postgresStore({ url: ":memory:" });
  const { epoch } = await store.open();
  const docs = Array.from({ length: 11_000 }, (_, i) => ({
    _id: `d${i}`,
    in: i % 2 ? ["alpha"] : ["beta", "*"],
    at: String(i).padStart(6, "0"),
  }));
  for (let i = 0; i < docs.length; i += 1_000) {
    await store.transaction(epoch, (tx) => tx.insert("things", docs.slice(i, i + 1_000)));
  }
  await store.index({ things: INDEXES.slice(0, 1) });
  assertEquals(await store.count("things", { in: { $in: ["alpha", "*"] } }), 11_000);
  assertEquals(
    ids(await store.find("things", { in: "alpha" }, { sort: { at: 1 }, limit: 2, skip: 5_000 })),
    ["d10001", "d10003"],
  );
  await store.close();
});

test("pglite: an org's entries are its own, go as it goes, and are made where it's copied", async () => {
  const pool = await postgresPool({ url: ":memory:" });
  const [from, to] = [schema(), schema()];
  const open = async (at: string, tenant: string) => {
    const store = await postgresStore({ pool, schema: at, tenant });
    const { epoch } = await store.open();
    await store.index({ things: INDEXES.slice(0, 1) });
    return { store, epoch };
  };
  const acme = await open(from, "acme");
  const other = await open(from, "other");
  await acme.store.transaction(
    acme.epoch,
    (tx) => tx.insert("things", [{ _id: "a", in: ["alpha"], at: "t1" }]),
  );
  await other.store.transaction(
    other.epoch,
    (tx) => tx.insert("things", [{ _id: "a", in: ["alpha"], at: "t9" }, { _id: "b", in: ["*"] }]),
  );
  const latest = (store: Store) =>
    store.find("things", { in: { $in: ["alpha", "*"] } }, { sort: { at: -1 }, limit: 5 });
  assertEquals(await latest(acme.store), [{ _id: "a", in: ["alpha"], at: "t1" }]);
  const entries = async (at: string) => {
    const { rows: [{ name }] } = await pool.writes.query(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace ` +
        `WHERE n.nspname = $1 AND c.relkind = 'r' AND c.relname LIKE 'lx\\_%' AND c.relname <> ` +
        `'lx_kept'`,
      [at],
    );
    const { rows } = await pool.writes.query(
      `SELECT tenant, count(*)::int AS n FROM "${at}"."${name}" GROUP BY tenant ORDER BY tenant`,
    );
    return rows;
  };
  assertEquals(await entries(from), [{ tenant: "acme", n: 1 }, { tenant: "other", n: 2 }]);
  // Where it goes has other orgs already, whose entries stay.
  await open(to, "there");
  await copyTenant({ from: { pool, schema: from }, to: { pool, schema: to }, tenant: "acme" });
  const script = await new Response(exportTenant({ pool, schema: from, tenant: "acme" })).text();
  assert(!script.includes("lx_"), "an org's data is its rows, not what indexes them");
  const moved = await open(to, "acme");
  assertEquals(await latest(moved.store), await latest(acme.store));
  assertEquals(await entries(to), [{ tenant: "acme", n: 1 }]);
  await dropTenant({ pool, schema: from, tenant: "acme" });
  assertEquals(await entries(from), [{ tenant: "other", n: 2 }]);
  await pool.close();
});

/** How many steps each store's plan of a page takes, and through what. */
test("sqlite and pglite find a page by an index that holds a list, and read its documents alone", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  let asked = "";
  const lite = await sqliteStore({
    path: ":memory:",
    open: () => ({
      exec: (sql) => db.exec(sql),
      close: () => {},
      prepare: (sql) => (asked = sql.includes("ORDER BY") ? sql : asked, db.prepare(sql)),
    }),
  });
  const pool = await postgresPool({ url: ":memory:" });
  const pg = await postgresStore({ pool, trace: (sql) => asked = sql });
  const docs = Array.from({ length: 2_000 }, (_, i) => ({
    _id: `d${i}`,
    in: [`s${i % 20}`, ...(i % 3 ? [] : ["*"])],
    at: String(i).padStart(5, "0"),
  }));
  for (const store of [lite, pg]) {
    const { epoch } = await store.open();
    await store.index({ things: INDEXES.slice(0, 1) });
    await store.transaction(epoch, (tx) => tx.insert("things", docs));
  }
  await pool.writes.query("ANALYZE");
  const page = { sort: { at: -1 as const }, limit: 10 };
  await lite.find("things", { in: { $in: ["s1", "*"] } }, page);
  const steps = db.prepare(`EXPLAIN QUERY PLAN ${asked}`).all().map((row) => String(row.detail));
  assert(
    steps.some((step) => /SEARCH e USING (COVERING )?INDEX lx_\w+_by/.test(step)),
    steps.join(),
  );
  assert(!steps.some((step) => /SCAN (d|e|nodes)\b/.test(step)), steps.join("\n"));
  const found = await pg.find("things", { in: { $in: ["s1", "*"] } }, page);
  const sql = asked.replace("$1", "'{s1,*}'").replaceAll(/\$\d+/g, "10");
  const { rows } = await pool.reads.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`);
  const plan = rows.map((row) => String(Object.values(row)[0])).join("\n");
  assert(/lx_\w+_by/.test(plan) && !/Seq Scan/.test(plan), plan);
  assert(/Index Scan using nodes_pkey on nodes d .*loops=10\)/.test(plan), plan);
  assertEquals(ids(found), ids(await lite.find("things", { in: { $in: ["s1", "*"] } }, page)));
  await Promise.all([lite.close(), pg.close()]);
  db.close();
  await pool.close();
});
