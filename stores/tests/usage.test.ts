/**
 * What events used (`Event.usage`), in every store: it commits with its
 * event whichever way the event does, comes back with it, and reads as the
 * documents of `sys.usage`, with the filters, sorts and totals documents
 * have. An entry is never dated after its event, which is how a read by time
 * finds it by the index. A log made before events had it gains it as it
 * opens. And `clear`, which empties a collection.
 */
import { assert, assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { aggregate, type Pipeline, plan } from "../../runtime/aggregate.ts";
import { compareBy, matches } from "../../runtime/mongo.ts";
import type {
  Doc,
  Emitted,
  Event,
  Filter,
  FindOptions,
  Store,
  UsageEntry,
} from "../../runtime/store.ts";
import { test } from "../../testing/mod.ts";
import { postgresPool, postgresStore } from "../sql/postgres/mod.ts";
import { sqliteStore } from "../sql/sqlite/mod.ts";
import { adapters, POSTGRES, temp } from "./adapters.ts";
import { schemaName } from "./pooled.ts";

const entry = (at: string, more: Partial<UsageEntry> = {}): UsageEntry => ({
  type: "llm",
  subject: "openai/small",
  quantities: { input: 100, output: 10 },
  at,
  ...more,
});

/** Events that used something, one that used two things, and one that used nothing. */
const EVENTS: (Emitted & { id: string })[] = [
  {
    id: "e1",
    type: "action.completed",
    data: { action: "step" },
    cause: "root",
    actor: { kind: "person", id: "ana" },
    at: "2026-10-01T10:00:00.000Z",
    usage: [
      entry("2026-10-01T09:59:00.000Z", {
        tags: { agent: "writer", space: "s1" },
        cost: 0.1,
        price: 0.125,
        costs: { input: 0.04, output: 0.06 },
      }),
      entry("2026-10-01T10:00:00.000Z", {
        type: "search",
        subject: "web",
        quantities: { queries: 2 },
        tags: { agent: "writer", space: "s1", "a.b": "dotted" },
        cost: 0.2,
        unpriced: ["price"],
      }),
    ],
  },
  { id: "nothing", type: "made", data: { usage: "not this" }, at: "2026-10-01T11:00:00.000Z" },
  // An id may hold a `#` of its own.
  {
    id: "corrects:e1#0",
    type: "usage.corrected",
    data: {},
    at: "2026-10-02T00:00:00.000Z",
    usage: [entry("2026-10-02T00:00:00.000Z", {
      quantities: {},
      tags: { agent: "writer" },
      price: -0.125,
      corrects: "e1#0",
    })],
  },
  {
    id: "e3",
    type: "action.failed",
    data: {},
    at: "2026-10-03T00:00:00.000Z",
    usage: [
      entry("2026-10-02T23:59:59.999Z", {
        subject: "other/large",
        quantities: {},
        tags: { agent: "checker" },
        failed: true,
      }),
      entry("2026-10-03T00:00:00.000Z", { cost: 0.3, price: 0, rule: "reviews/ai", note: null }),
    ],
  },
];

const ROWS: Doc[] = EVENTS.flatMap(({ id, usage = [] }) =>
  usage.map((each, i) => ({ ...each, _id: `${id}#${i}`, event: id }))
);

const FILTERS: Filter[] = [
  {},
  { _id: "e1#1" },
  { _id: { $eq: "corrects:e1#0#0" } },
  { _id: "e1" },
  { _id: "e1#7" },
  { _id: "nothing#0" },
  { _id: { $in: ["e1#0", "e3#1", "e1#0", "gone#0"] } },
  { _id: { $nin: ["e1#0"] } },
  { _id: { $ne: "e1#0" } },
  { _id: { $gt: "e1#0" } },
  { _id: { $regex: "^e1#" } },
  { $and: [{ _id: "e1#0" }, { type: "llm" }] },
  { $or: [{ _id: "e1#0" }, { _id: "e3#0" }] },
  { event: "e1" },
  { event: { $in: ["e1", "e3"] }, type: "llm" },
  { event: { $exists: true } },
  { event: { $ne: "e1" } },
  { type: "llm" },
  { type: { $in: ["search", "image"] } },
  { "tags.agent": "writer" },
  { "tags.agent": { $in: ["checker", "nobody"] } },
  { "tags.agent": { $exists: false } },
  { "tags.space": { $exists: true }, cost: { $gt: 0.1 } },
  { "quantities.input": { $gte: 100 } },
  { price: null },
  { price: { $lt: 0 } },
  { price: { $exists: true } },
  { note: { $exists: true } },
  { unpriced: "price" },
  { failed: true },
  { corrects: "e1#0" },
  { subject: { $regex: "^OPENAI/", $options: "i" } },
  { $or: [{ type: "search" }, { failed: true }] },
  { $nor: [{ type: "search" }, { "tags.agent": "writer" }] },
  { cost: { $not: { $gt: 0.1 } } },
  // By time, whole days and to the instant.
  { at: { $gte: "2026-10-02" } },
  { at: { $gte: "2026-10-01", $lt: "2026-10-02" } },
  { at: { $gte: "2026-10-02", $lt: "2026-10-03" } },
  { at: { $gt: "2026-10-02T23:59:59.999Z" } },
  { at: { $lt: "2026-10-01T10:00:00.000Z" } },
  { at: "2026-10-01T10:00:00.000Z" },
  { at: { $ne: "2026-10-01T10:00:00.000Z" } },
  { at: { $exists: false } },
  { $and: [{ at: { $gte: "2026-10-01" } }, { at: { $gte: "2026-10-03" } }] },
  { $or: [{ at: { $gte: "2026-10-03" } }, { type: "search" }] },
  { _id: "e3#0", at: { $gte: "2026-10-03" } },
  { at: { $gte: "2027-01-01" } },
];

const PAGES: FindOptions[] = [
  { sort: { at: -1 } },
  { sort: { at: 1 }, limit: 2 },
  { sort: { at: -1 }, skip: 1, limit: 2 },
  { sort: { price: 1, at: -1 } },
  { sort: { "tags.agent": 1 } },
  { sort: { _id: -1 } },
  { sort: { event: 1, at: -1 } },
  { limit: 3 },
  { skip: 2 },
];

const PIPELINES: Pipeline[] = [
  [{
    $group: { _id: null, n: { $count: {} }, cost: { $sum: "$cost" }, price: { $sum: "$price" } },
  }],
  [{ $group: { _id: { $substr: ["$at", 0, 10] }, cost: { $sum: "$cost" } } }],
  [
    { $match: { at: { $gte: "2026-10-01", $lt: "2026-10-03" } } },
    {
      $group: {
        _id: { day: { $substr: ["$at", 0, 10] }, agent: "$tags.agent" },
        input: { $sum: "$quantities.input" },
        most: { $max: "$cost" },
        mean: { $avg: "$cost" },
        n: { $count: {} },
      },
    },
    { $sort: { input: -1 } },
  ],
  [{ $group: { _id: "$event", n: { $count: {} } } }],
  [{ $group: { _id: null, first: { $min: "$_id" }, last: { $max: "$at" } } }],
  [{ $match: { type: "llm" } }, { $sort: { at: -1 } }, { $limit: 2 }],
  [{ $match: { type: "none" } }, { $group: { _id: null, n: { $count: {} } } }],
];

/** The three ways events commit: alone, after a read (a database transaction), in a command. */
const WAYS: Record<string, (store: Store, epoch: number, events: Emitted[]) => Promise<Event[]>> = {
  "alone": async (store, epoch, events) =>
    (await store.transaction(epoch, (tx) => {
      for (const event of events) tx.emit(event);
      return Promise.resolve();
    })).events,
  "with a transaction's writes": async (store, epoch, events) =>
    (await store.transaction(epoch, async (tx) => {
      await tx.update("m", { _id: "one" }, { $inc: { n: 1 } }, { upsert: true });
      for (const event of events) tx.emit(event);
    })).events,
  "in a command": async (store, epoch, events) => {
    const run = store.command?.(epoch, {
      steps: [
        {
          write: { op: "insert", collection: "m", docs: [{ _id: crypto.randomUUID() }] },
          record: true,
        },
        ...events.map((emit) => ({ emit })),
      ],
      blobs: [],
    });
    if (!run) return await WAYS.alone(store, epoch, events);
    const [created, ...rest] = (await run).events;
    // The write's own event: now, and nothing used.
    assertEquals([created.type, created.usage], ["m.created", undefined]);
    assert(created.at > "2026-10-04");
    return rest;
  },
};

for (const [name, make] of Object.entries(adapters)) {
  for (const [way, commit] of Object.entries(WAYS)) {
    test(`${name}: what events used commits ${way}, and comes back as it went in`, async () => {
      const store = await make();
      const { epoch } = await store.open();
      const committed = await commit(store, epoch, EVENTS);
      const expected = EVENTS.map((event, i) => ({ ...event, seq: committed[i].seq }));
      assertEquals(committed, expected);
      const log = (await store.events(0)).filter((event) => event.type !== "m.created");
      assertEquals(log, expected);
      assertEquals(
        (await store.related("root", ["action.completed"])).map((event) => event.usage),
        [EVENTS[0].usage],
      );
      assertEquals(await store.find("sys.usage"), ROWS);

      // An id already in the log adds nothing again, whatever it brings.
      const again = await commit(store, epoch, [{ ...EVENTS[0], usage: [entry("2026-10-01")] }]);
      assertEquals(again, []);
      assertEquals(await store.count("sys.usage"), ROWS.length);

      // With no time of its own an event is of now, and an entry no later than it, in order.
      const before = new Date().toISOString();
      const [now] = await commit(store, epoch, [{
        id: "now",
        type: "made",
        data: {},
        usage: [
          entry("2999-01-01T00:00:00.000Z"),
          entry("2026-10-05T00:00:00.000Z"),
          entry("2026-10-04T00:00:00.000Z"),
        ],
      }]);
      assert(now.at >= before && now.at <= new Date().toISOString());
      const times = ["2026-10-04T00:00:00.000Z", "2026-10-05T00:00:00.000Z", now.at];
      assertEquals(now.usage?.map((use) => use.at), times);
      // Each is found by its own time, though its event is of another.
      for (const [i, at] of times.entries()) {
        for (const filter of [{ at }, { at: { $gte: at, $lte: at } }]) {
          assertEquals(
            (await store.find("sys.usage", { ...filter, event: { $ne: "e3" } })).map((r) => r._id),
            [`now#${i}`],
          );
        }
      }
      // An empty list is no usage.
      const [none] = await commit(store, epoch, [{ id: "none", type: "x", data: {}, usage: [] }]);
      assertEquals("usage" in none, false);
      await store.close();
    });
  }

  test(`${name}: usage answers every filter, page and total as documents do`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    await WAYS.alone(store, epoch, EVENTS);
    for (const filter of FILTERS) {
      const expected = ROWS.filter((row) => matches(row, filter));
      const said = JSON.stringify(filter);
      assertEquals(await store.find("sys.usage", filter), expected, said);
      assertEquals(await store.count("sys.usage", filter), expected.length, said);
      assertEquals(await store.findOne("sys.usage", filter), expected[0] ?? null, said);
      const [total] = await store.aggregate(
        "sys.usage",
        plan([{ $match: filter }, { $group: { _id: null, cost: { $sum: "$cost" } } }]),
      );
      assertAbout(
        (total?.cost ?? 0) as number,
        expected.reduce((sum, row) => sum + ((row.cost as number) ?? 0), 0),
      );
    }
    for (const options of PAGES) {
      const sorted = [...ROWS].sort(compareBy(options.sort));
      const start = options.skip ?? 0;
      assertEquals(
        await store.find("sys.usage", {}, options),
        sorted.slice(start, options.limit === undefined ? undefined : start + options.limit),
        JSON.stringify(options),
      );
    }
    for (const pipeline of PIPELINES) {
      const [found, expected] = [
        await store.aggregate("sys.usage", plan(pipeline)),
        aggregate(ROWS, pipeline),
      ];
      assertEquals(rounded(found), rounded(expected), JSON.stringify(pipeline));
    }
    // Inside a transaction too: what's committed.
    await store.transaction(epoch, async (tx) => {
      tx.emit({ type: "made", data: {}, usage: [entry("2026-10-04")] });
      assertEquals(await tx.count("sys.usage", { type: "llm" }), 4);
      assertEquals(await tx.findOne("sys.usage", { _id: "e1#1" }), ROWS[1]);
    });
    assertEquals(await store.count("sys.usage", { type: "llm" }), 5);
    // No document is one, and no collection of a like name.
    assertEquals(await store.find("usage"), []);
    await store.close();
  });

  test(`${name}: sums of usage are those of the same documents`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    const amounts = Array.from({ length: 500 }, (_, i) => ((i * 7919) % 1000) / 1e4 + 0.1);
    await store.transaction(epoch, async (tx) => {
      await tx.insert("kept", amounts.map((cost, i) => ({ _id: `${i}`, cost, day: i % 7 })));
      amounts.forEach((cost, i) =>
        tx.emit({
          id: `${i}`,
          type: "made",
          data: {},
          usage: [entry("2026-10-01", { cost, day: i % 7 })],
        })
      );
    });
    const totals = plan([{ $group: { _id: "$day", cost: { $sum: "$cost" }, n: { $count: {} } } }]);
    assertEquals(
      await store.aggregate("sys.usage", totals),
      await store.aggregate("kept", totals),
    );
    await store.close();
  });

  test(`${name}: a transaction of very many events commits whole, in order, or not at all`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    const many = Array.from({ length: 8_000 }, (_, i): Emitted => ({
      id: `u${i}`,
      type: "made",
      data: {},
      at: "2026-10-01T00:00:00.000Z",
      usage: [entry("2026-10-01T00:00:00.000Z", { cost: 1 })],
    }));
    await assertRejects(
      () =>
        store.transaction(epoch, async (tx) => {
          await tx.insert("m", [{ _id: "twice" }]);
          await tx.insert("m", [{ _id: "twice" }]);
          for (const event of many) tx.emit(event);
        }),
      Error,
      "Duplicate _id",
    );
    assertEquals(await store.count("sys.usage"), 0);
    const events = await WAYS.alone(store, epoch, many);
    assertEquals(events.map((event) => event.id), many.map((event) => event.id));
    const log = await store.events(0, 9_000);
    assertEquals(events.map((event) => event.seq), log.map((event) => event.seq));
    assertEquals(await store.count("sys.usage", { cost: 1 }), many.length);
    await store.close();
  });

  test(`${name}: dropping old payloads leaves what the calls used`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    await store.indexPayloads?.();
    const usage = [entry("2026-10-01T00:00:00.000Z", { cost: 1 })];
    await WAYS.alone(store, epoch, [{
      id: "c",
      type: "action.completed",
      data: { action: "step", result: "long" },
      at: "2026-10-01T00:00:00.000Z",
      usage,
    }]);
    const { result } = await store.transaction(
      epoch,
      (tx) => tx.dropPayloads!({ actions: ["step"], before: "2026-10-02", limit: 10 }),
    );
    assertEquals(result.dropped, 1);
    const [event] = await store.events(0);
    assertEquals([event.data, event.usage], [{ action: "step", dropped: true }, usage]);
    await store.close();
  });

  test(`${name}: clear empties a collection, its vectors too, and nothing beside it`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      for (const collection of ["old", "older"]) {
        await tx.insert(collection, [{ _id: "a", n: 1 }, { _id: "b", n: 2 }]);
        await tx.putVector({ collection, doc: "a", field: "e", embedding: [1, 0] });
      }
    });
    const { result, events } = await store.transaction(epoch, async (tx) => {
      await tx.insert("old", [{ _id: "c", n: 3 }]);
      await tx.delete("old", { _id: "b" });
      const had = await tx.clear("old");
      // Gone for what follows in the transaction: its ids are free.
      assertEquals(await tx.count("old"), 0);
      await tx.insert("old", [{ _id: "a", n: 9 }]);
      return [had, await tx.clear("none")];
    });
    assertEquals([result, events], [[2, 0], []]);
    assertEquals(await store.find("old"), [{ _id: "a", n: 9 }]);
    assertEquals(await store.nearest("old", "e", [1, 0]), []);
    assertEquals(await store.count("older"), 2);
    assertEquals((await store.nearest("older", "e", [1, 0])).map((doc) => doc._id), ["a"]);
    // Rolled back with its transaction.
    await store.transaction(epoch, async (tx) => {
      await tx.clear("older");
      throw new Error("no");
    }).catch(() => {});
    assertEquals(await store.count("older"), 2);
    await store.close();
  });

  test(`${name}: append writes events at once, ahead of those emitted, and rolls back with them`, async () => {
    const store = await make();
    const { epoch } = await store.open();
    await store.transaction(epoch, (tx) => Promise.resolve(tx.emit(EVENTS[0])));
    const { result, events } = await store.transaction(epoch, async (tx) => {
      tx.emit({ id: "emitted", type: "made", data: {} });
      const first = await tx.append([EVENTS[2], EVENTS[0]]);
      // One there already, in the log or from before in this transaction, is no other.
      const then = await tx.append([EVENTS[2], EVENTS[3], { type: "made", data: { n: 1 } }]);
      return [first, then];
    });
    assertEquals(result.map((added) => added.length), [1, 2]);
    assertEquals(events.map((event) => event.id), ["emitted"], "it answers those emitted");
    const [, ...log] = await store.events(0);
    assertEquals(log, [...result.flat(), ...events], "in the log's order, as it answered them");
    assertEquals([log[0].at, log[0].usage], [EVENTS[2].at, EVENTS[2].usage]);
    await assertRejects(() =>
      store.transaction(epoch, async (tx) => {
        await tx.append([{ id: "gone", type: "made", data: {} }]);
        throw new Error("no");
      })
    );
    await store.transaction(epoch, (tx) => Promise.resolve(tx.emit({ type: "made", data: {} })));
    assertEquals((await store.events(0)).map((event) => event.id).includes("gone"), false);
    assertEquals(await store.count("sys.usage", { type: "llm" }), 4);
    await store.close();
  });
}

/** Sums of fractions differ in their last digits by the order they're added in. */
const rounded = (docs: Doc[]) =>
  docs.map((doc) =>
    Object.fromEntries(
      Object.entries(doc).map(([key, value]) => [
        key,
        typeof value === "number" ? Number(value.toFixed(9)) : value,
      ]),
    )
  );
function assertAbout(found: number, expected: number) {
  assert(Math.abs(found - expected) < 1e-9, `${found} is not ${expected}`);
}

/** What a read of usage may look at, and the index that must find it. */
const FOUND: [Filter, string][] = [
  [{ at: { $gte: "2026-10-01", $lt: "2026-11-01" } }, "events_usage"],
  [{ $and: [{ at: { $gte: "2026-10-01" } }, { "tags.person": "ana" }] }, "events_usage"],
  [{ _id: "e1#0" }, "id"],
  [{ event: { $in: ["e1", "e3"] } }, "id"],
];

test("sqlite: usage is found by its index or its event's id, never by reading the log", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const asked: [string, unknown[]][] = [];
  let raw: InstanceType<typeof DatabaseSync>;
  const store = await sqliteStore({
    path: temp(),
    open: (path) => {
      const db = raw = new DatabaseSync(path);
      return {
        exec: (sql) => db.exec(sql),
        close: () => db.close(),
        prepare: (sql) => {
          const statement = db.prepare(sql);
          return {
            all: (...params) => (asked.push([sql, params]), statement.all(...params)),
            get: (...params) => statement.get(...params),
            run: (...params) => statement.run(...params),
          };
        },
      };
    },
  });
  for (const [filter, index] of [...FOUND, [{}, "events_usage"] as const]) {
    asked.length = 0;
    await store.find("sys.usage", filter);
    const [sql, params] = asked[0];
    const steps = raw!.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params as string[])
      .map((row) => String(row.detail)).filter((step) => /\be\b/.test(step));
    const by = index === "id" ? "sqlite_autoindex_events_1 (id=?)" : `${index} (at>?)`;
    assertEquals(steps, [`SEARCH e USING INDEX ${by}`], JSON.stringify(filter));
  }
  await store.close();
});

test("pglite: usage by time is found by its index, never by reading the log", async () => {
  const pool = await postgresPool({ url: ":memory:" });
  const asked: string[] = [];
  try {
    const store = await postgresStore({ pool, trace: (sql) => asked.push(sql) });
    // A log this small reads faster whole: asked to read none whole, it reads the index.
    await pool.reads.query("SET enable_seqscan = off");
    for (const [filter, index] of FOUND.filter(([, index]) => index !== "id")) {
      asked.length = 0;
      await store.find("sys.usage", filter);
      // Any parameters do: only the plan's shape matters.
      const sql = asked[0].replace(/\$\d+::text\[\]/g, "'{a}'::text[]").replace(/\$\d+/g, "'1'");
      const { rows } = await pool.reads.query(`EXPLAIN ${sql}`);
      const plan = rows.map((row) => String(Object.values(row)[0])).join("\n");
      assertStringIncludes(plan, `(at)::text >= '1'::text`);
      assertStringIncludes(plan, `Index Scan using ${index}`, JSON.stringify(filter));
    }
  } finally {
    await pool.close();
  }
});

/** A log of before events had usage, which a store of now opens. */
const before = [
  { id: "old1", type: "made", data: { n: 1 }, at: "2026-09-01T00:00:00.000Z" },
  { id: "old2", type: "made", data: {}, cause: "old1", at: "2026-09-02T00:00:00.000Z" },
];

async function carriesOn(store: Store) {
  const { epoch } = await store.open();
  assertEquals(await store.events(0), before.map((event, i) => ({ ...event, seq: i + 1 })));
  assertEquals(await store.find("sys.usage"), []);
  const events = await WAYS.alone(store, epoch, EVENTS);
  assertEquals(events[0].seq, 3);
  assertEquals(await store.find("sys.usage", { at: { $gte: "2026-10-01" } }), ROWS);
}

test("sqlite: a log made before events had usage gains it as it opens", async () => {
  const path = temp();
  const { DatabaseSync } = await import("node:sqlite");
  const old = new DatabaseSync(path);
  old.exec(
    "CREATE TABLE events (seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, type TEXT NOT NULL, " +
      "data TEXT NOT NULL, cause TEXT, at TEXT NOT NULL, actor TEXT) STRICT",
  );
  for (const { id, type, data, cause, at } of before) {
    old.prepare("INSERT INTO events (id, type, data, cause, at) VALUES (?, ?, ?, ?, ?)")
      .run(id, type, JSON.stringify(data), cause ?? null, at);
  }
  old.close();
  const store = await sqliteStore({ path });
  await carriesOn(store);
  await store.close();
  // Opened again, it's as it was left.
  const again = await sqliteStore({ path });
  assertEquals(await again.count("sys.usage"), ROWS.length);
  await again.close();
});

for (const [name, url] of Object.entries({ pglite: ":memory:", postgres: POSTGRES })) {
  if (!url) continue;
  test(`${name}: a schema made before events had usage gains it, for all its tenants`, async () => {
    const pool = await postgresPool({ url });
    const schema = schemaName();
    // A schema as the release before made it: one of now, without the column and its index.
    const made = await postgresPool({ url });
    const [old, writer] = url === ":memory:" ? [pool, pool] : [made, made];
    const first = await postgresStore({ pool: old, schema, tenant: "t" });
    await first.close();
    const events = `"${schema}".events`;
    await writer.writes.query(`ALTER TABLE ${events} DROP COLUMN usage`);
    for (const [i, { id, type, data, cause, at }] of before.entries()) {
      for (const tenant of ["t", "u"]) {
        await writer.writes.query(
          `INSERT INTO ${events} (tenant, seq, id, type, data, cause, at) VALUES ` +
            `($1, $2, $3, $4, $5::jsonb, $6, $7)`,
          [tenant, i + 1, id, type, JSON.stringify(data), cause ?? null, at],
        );
      }
    }
    await made.close();
    const { forget } = await import("../sql/postgres/layout.ts");
    forget(pool, schema);
    const stores = await Promise.all(
      ["t", "u"].map((tenant) => postgresStore({ pool, schema, tenant })),
    );
    await carriesOn(stores[0]);
    // The other tenant has none of it, and its own.
    assertEquals(await stores[1].find("sys.usage"), []);
    assertEquals(await stores[1].aggregate("sys.usage", plan(PIPELINES[0])), []);
    await carriesOn(stores[1]);
    const { rows } = await pool.reads.query(
      "SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND indexname = 'events_usage'",
      [schema],
    );
    assertEquals(rows.length, 1);
    await pool.writes.query(`DROP SCHEMA "${schema}" CASCADE`);
    for (const store of stores) await store.close();
    await pool.close();
  });
}
