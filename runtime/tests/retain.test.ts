/**
 * Retention (retain.ts): past an Action's `retain`, or the app's for those
 * that don't say, the owner's sweep drops what its calls were given and
 * answered, and marks each event `dropped`. The events stay, every other
 * field as it was, an `action.failed`'s error included. Actions kept for
 * good are untouched, a retry still learns its call completed, and a SQL
 * store finds what to drop by an index, a batch at a time: one made as the
 * owner first sweeps, so a log no one sweeps never pays for it.
 */
import { assert, assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
  type Event,
  manualClock,
  type Store,
} from "../mod.ts";
import { RESULTS } from "../ops.ts";
import { sweep, SWEEP_BATCH } from "../retain.ts";
import type { Transaction } from "../store.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { type SqliteDatabase, sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { durableStore } from "../../stores/sql/sqlite/durable.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { forget } from "../../stores/sql/postgres/layout.ts";
import { durableStorage } from "../../stores/tests/durable.ts";
import { pooled } from "../../stores/tests/pooled.ts";
import { tempFile, test } from "../../testing/mod.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** How often each Action's code ran. */
const ran = { add: 0, outer: 0 };

const text = { type: "object", properties: { text: { type: "string" } } } as const;

const notes = defineFeature({
  name: "notes",
  actions: {
    "note.add": defineAction({
      input: text,
      retain: "2h",
      run: (_ctx, input) => {
        ran.add++;
        return { saved: input.text };
      },
    }),
    // Its token is private: the whole result is kept apart, and goes with the event's.
    "note.share": defineAction({
      input: text,
      retain: "2h",
      private: ["token"],
      run: (_ctx, input) => ({ text: input.text, token: "tok_1" }),
    }),
    "note.fail": defineAction({
      input: text,
      retain: 2 * HOUR,
      run: () => {
        throw new Error("No notes today");
      },
    }),
    // Kept for good.
    "note.keep": defineAction({ input: text, run: (_ctx, input) => ({ kept: input.text }) }),
    // Kept for good; what it calls isn't. It fails once, after its call.
    "note.outer": defineAction({
      input: text,
      run: async (ctx, input) => {
        const saved = await ctx.call("note.add", input);
        if (ran.outer++ === 0) throw new Error("It fails once");
        return { saved };
      },
    }),
  },
});

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  "durable object": async () => await durableStore(await durableStorage(tempFile(".sqlite"))),
  pglite: () => postgresStore({ url: ":memory:" }),
  // A tenant of a schema it shares with another: the sweep never reaches the other's.
  "pglite tenant": () => pooled(":memory:"),
};

/** The call an event belongs to: its own id for a start, its cause for the rest. */
const callOf = (event: Event) => event.type === "action.started" ? event.id : event.cause;

/** An event as the sweep leaves it when its call is one of `calls`: without its payload. */
const dropped = (calls: string[]) => (event: Event): Event => {
  if (!calls.includes(callOf(event) ?? "")) return event;
  const field = { "action.started": "input", "action.completed": "result" }[event.type];
  if (!field) return event;
  const { [field]: _, ...data } = event.data;
  return { ...event, data: { ...data, dropped: true } };
};

for (const [kind, make] of Object.entries(stores)) {
  test(`${kind}: past its retain, a call's input and result go, and the rest of its events stay`, async () => {
    Object.assign(ran, { add: 0, outer: 0 });
    const store = await make();
    const clock = manualClock(Date.now());
    const rt = await createRuntime({ store, features: [notes], clock });
    try {
      assertEquals(await rt.call("note.add", { text: "a" }, { id: "c1" }), { saved: "a" });
      await rt.call("note.share", { text: "b" }, { id: "c2" });
      await assertRejects(() => rt.call("note.fail", { text: "c" }, { id: "c3" }));
      await rt.call("note.keep", { text: "d" }, { id: "c4" });
      await rt.idle();
      const before = await store.events(0);
      assertEquals((await store.findOne(RESULTS, { _id: "c2" }))?.result, {
        text: "b",
        token: "tok_1",
      });

      // An hour on, nothing is two hours old.
      clock.advance(HOUR);
      await rt.idle();
      assertEquals(await store.events(0), before);

      clock.advance(2 * HOUR);
      await rt.idle();
      const after = await store.events(0);
      assertEquals(after, before.map(dropped(["c1", "c2", "c3"])));
      // What a failure said stays; a result kept whole apart goes with its event's.
      const failed = after.find((e) => e.type === "action.failed" && e.cause === "c3")!;
      assertStringIncludes(JSON.stringify(failed.data.error), "No notes today");
      assertEquals(await store.findOne(RESULTS, { _id: "c2" }), null);
      assertEquals(
        after.filter((e) => e.data.dropped).map((e) => [e.type, callOf(e)]),
        [
          ["action.started", "c1"],
          ["action.completed", "c1"],
          ["action.started", "c2"],
          ["action.completed", "c2"],
          ["action.started", "c3"],
        ],
      );

      // Retried, it answers that it completed, without running again: the input's hash stays,
      // so another input is still another call.
      assertEquals(await rt.call("note.add", { text: "a" }, { id: "c1" }), undefined);
      assertEquals(await rt.call("note.share", { text: "b" }, { id: "c2" }), undefined);
      assertEquals(ran.add, 1);
      await assertRejects(
        () => rt.call("note.add", { text: "z" }, { id: "c1" }),
        Error,
        "already used for a different call",
      );

      // The next sweeps find nothing more to drop.
      clock.advance(DAY);
      await rt.idle();
      assertEquals(await store.events(0), after);
    } finally {
      await rt.close();
    }
  });
}

test("a nested call retried past its retain answers from its record, without running again", async () => {
  Object.assign(ran, { add: 0, outer: 0 });
  const store = memoryStore();
  const clock = manualClock(Date.now());
  const rt = await createRuntime({ store, features: [notes], clock });
  try {
    await assertRejects(() => rt.call("note.outer", { text: "a" }, { id: "o1" }), Error, "once");
    clock.advance(3 * HOUR);
    await rt.idle();
    const nested = (await store.events(0)).find((e) =>
      e.type === "action.completed" && e.data.action === "note.add"
    )!;
    assertEquals(nested.data.dropped, true);
    // Its nested call completed: it isn't made again, and its result is gone.
    assertEquals(await rt.call("note.outer", { text: "a" }, { id: "o1" }), {});
    assertEquals(ran, { add: 1, outer: 2 });
  } finally {
    await rt.close();
  }
});

/** What each Action's calls hold of their payloads now: started's input, completed's result. */
async function payloads(store: Store) {
  const held: Record<string, unknown[]> = {};
  for (const event of await store.events(0)) {
    if (event.type !== "action.started" && event.type !== "action.completed") continue;
    const field = event.type === "action.started" ? "input" : "result";
    (held[String(event.data.action)] ??= []).push(
      event.data.dropped ? "dropped" : event.data[field],
    );
  }
  return held;
}

test("the app's retain is for the Actions that don't say: an Action's own, or false, wins", async () => {
  const app = defineFeature({
    name: "app",
    actions: {
      "app.plain": defineAction({ run: () => 1 }),
      "app.audit": defineAction({ retain: false, run: () => 2 }),
      "app.long": defineAction({ retain: "1d", run: () => 3 }),
      // Unrecorded: nothing of it is on the record, nor to drop.
      "app.peek": defineAction({ record: false, run: () => 4 }),
    },
  });
  const store = memoryStore();
  const clock = manualClock(Date.now());
  const rt = await createRuntime({ store, features: [app], clock, retain: "2h" });
  try {
    for (const action of ["app.plain", "app.audit", "app.long", "app.peek"]) {
      await rt.call(action, {});
    }
    clock.advance(3 * HOUR);
    await rt.idle();
    assertEquals(await payloads(store), {
      "app.plain": ["dropped", "dropped"],
      "app.audit": [{}, 2],
      "app.long": [{}, 3],
    });
    clock.advance(DAY);
    await rt.idle();
    assertEquals(await payloads(store), {
      "app.plain": ["dropped", "dropped"],
      "app.audit": [{}, 2],
      "app.long": ["dropped", "dropped"],
    });
  } finally {
    await rt.close();
  }
});

test("with no retain anywhere, nothing is dropped and no sweep runs", async () => {
  const store = memoryStore();
  let swept = 0;
  const watched: Store = {
    ...store,
    transaction: (owner, work, options) =>
      store.transaction(owner, (tx) =>
        work({
          ...tx,
          dropPayloads: (drop) => (swept++, tx.dropPayloads!(drop)),
        }), options),
  };
  const clock = manualClock(Date.now());
  const app = defineFeature({
    name: "app",
    actions: { "app.plain": defineAction({ run: () => 1 }) },
  });
  const rt = await createRuntime({ store: watched, features: [app], clock });
  try {
    await rt.call("app.plain", {});
    clock.advance(30 * DAY);
    await rt.idle();
    assertEquals(await payloads(store), { "app.plain": [{}, 1] });
    assertEquals(swept, 0);
  } finally {
    await rt.close();
  }
});

test("retain is an hour at least, on a recorded Action; retainSweep a number of ms", async () => {
  const one = (def: Parameters<typeof defineAction>[0]) =>
    defineFeature({ name: "one", actions: { "one.do": defineAction(def) } });
  const refused = async (options: Partial<Parameters<typeof createRuntime>[0]>, says: string) => {
    const error = await assertRejects(() =>
      createRuntime({ store: memoryStore(), features: [one({ run: () => 1 })], ...options })
    );
    assertStringIncludes((error as Error).message, says);
  };
  await refused({ features: [one({ retain: "30m", run: () => 1 })] }, "an hour or more");
  await refused({ features: [one({ retain: "soon", run: () => 1 })] }, "an hour or more");
  await refused(
    { features: [one({ record: false, retain: "1d", run: () => 1 })] },
    "nothing to retain",
  );
  await refused({ retain: 60_000 }, "an hour or more");
  await refused({ retainSweep: 0 }, "retainSweep");
  // An hour, in any of its forms, is enough.
  for (const retain of ["1h", "60m", HOUR, "1.5h"]) {
    const rt = await createRuntime({
      store: memoryStore(),
      features: [one({ retain, run: () => 1 })],
      retain,
    });
    await rt.close();
  }
});

test("a sweep goes a batch at a time, each group to its own time, until a batch comes back short", async () => {
  const left = new Map([["a", 5], ["b", 2]]);
  const asked: [string, string, number][] = [];
  const drop = (actions: string[], before: string, limit: number) => {
    const n = Math.min(left.get(actions[0])!, limit);
    left.set(actions[0], left.get(actions[0])! - n);
    asked.push([actions.join(), before, n]);
    return Promise.resolve(n);
  };
  const now = Date.parse("2026-12-18T12:00:00.000Z");
  const groups = new Map([[HOUR, ["a"]], [DAY, ["b"]]]);
  assertEquals(await sweep(groups, now, drop, { batch: 2 }), 7);
  assertEquals(asked, [
    ["a", "2026-12-18T11:00:00.000Z", 2],
    ["a", "2026-12-18T11:00:00.000Z", 2],
    ["a", "2026-12-18T11:00:00.000Z", 1],
    ["b", "2026-12-17T12:00:00.000Z", 2],
    ["b", "2026-12-17T12:00:00.000Z", 0],
  ]);
  // Stopped (the owner closing), it starts no other batch.
  const stop = new AbortController();
  stop.abort();
  assertEquals(await sweep(groups, now, drop, { batch: 2, signal: stop.signal }), 0);
});

test("the owner sweeps more than a batch, a commit each", async () => {
  const store = memoryStore();
  const batches: number[] = [];
  const watched: Store = {
    ...store,
    transaction: (owner, work, options) =>
      store.transaction(owner, (tx) =>
        work({
          ...tx,
          dropPayloads: async (drop) => {
            const done = await tx.dropPayloads!(drop);
            batches.push(done.dropped);
            return done;
          },
        }), options),
  };
  const clock = manualClock(Date.now());
  const app = defineFeature({
    name: "app",
    actions: { "app.plain": defineAction({ retain: "1h", run: () => 1 }) },
  });
  const rt = await createRuntime({ store: watched, features: [app], clock });
  try {
    // Two events a call: a batch and a half.
    const calls = Math.ceil(SWEEP_BATCH * 0.75);
    for (let i = 0; i < calls; i++) await rt.call("app.plain", {});
    batches.length = 0;
    clock.advance(2 * HOUR);
    await rt.idle();
    assertEquals(batches, [SWEEP_BATCH, 2 * calls - SWEEP_BATCH]);
    assertEquals((await payloads(store))["app.plain"].filter((p) => p !== "dropped"), []);
  } finally {
    await rt.close();
  }
});

/** Calls of `a` and `b`, as a store records them: each type of a call's events, and others. */
async function seed(store: Store, epoch: number) {
  await store.transaction(epoch, (tx) => {
    for (const [i, action] of ["a", "b", "a", "a"].entries()) {
      const id = `${action}${i}`;
      tx.emit({
        id,
        type: "action.started",
        data: { action, input: { i }, inputHash: `h${i}`, startedAt: "2026-12-18", attempt: 1 },
        actor: { kind: "person", id: "ana" },
      });
      tx.emit({ id: `${id}:retry:2`, type: "action.retried", data: { action }, cause: id });
      tx.emit({
        type: i === 2 ? "action.failed" : "action.completed",
        data: {
          action,
          ...(i === 2 ? { error: { message: "no" } } : { result: { i } }),
          ...(i === 3 ? { private: true } : {}),
          ms: 1,
          attempt: 1,
        },
        cause: id,
      });
    }
    tx.emit({ type: "thing.created", data: { action: "a", _id: "x", doc: { _id: "x" } } });
    return Promise.resolve();
  });
}

const drop = (store: Store, epoch: number, before: string, limit = 100) =>
  store.transaction(epoch, (tx: Transaction) => tx.dropPayloads!({ actions: ["a"], before, limit }))
    .then(({ result }) => result);

for (const [kind, make] of Object.entries(stores)) {
  test(`${kind}: a store drops calls' payloads a batch at a time, only those asked for, once`, async () => {
    const store = await make();
    try {
      const { epoch } = await store.open();
      await seed(store, epoch);
      const was = await store.events(0);
      const past = "1970-01-01T00:00:00.000Z";
      const future = new Date(Date.now() + DAY).toISOString();
      assertEquals(await drop(store, epoch, past), { dropped: 0, private: [] });
      assertEquals(await store.events(0), was);
      // `a`'s three starts and two completions, two at a time; then nothing is left.
      const results = [];
      for (let i = 0; i < 4; i++) results.push(await drop(store, epoch, future, 2));
      assertEquals(results.map((r) => r.dropped), [2, 2, 1, 0]);
      assertEquals(results.flatMap((r) => r.private), ["a3"]);
      assertEquals(await store.events(0), was.map(dropped(["a0", "a2", "a3"])));
      // An owner that lost the store drops nothing.
      await store.open();
      await assertRejects(() => drop(store, epoch, future), Error, "fenced");
    } finally {
      await store.close();
    }
  });
}

/**
 * The runtime's SQLite, every statement it's asked to prepare heard: the
 * sweep's is asked how SQLite would run it.
 */
async function heard(path: string, statements: string[]): Promise<SqliteDatabase> {
  const db: SqliteDatabase = "Bun" in globalThis
    ? new (await import(BUN_SQLITE)).Database(path, { create: true })
    : new (await import(NODE_SQLITE)).DatabaseSync(path);
  return {
    exec: (sql) => db.exec(sql),
    prepare: (sql) => (statements.push(sql), db.prepare(sql)),
    close: () => db.close(),
    function: db.function?.bind(db),
    get isTransaction() {
      return db.isTransaction ?? db.inTransaction;
    },
  };
}

// Not literal, so no checker or bundler tries to resolve the one this runtime lacks.
const BUN_SQLITE = "bun:sqlite";
const NODE_SQLITE = "node:sqlite";

test("sqlite: the sweep reads its index, made only when asked", async () => {
  const path = tempFile(".sqlite");
  const statements: string[] = [];
  // The first connection the store opens is its writer.
  let raw: SqliteDatabase | undefined;
  const open = async (at: string) => {
    const db = await heard(at, statements);
    raw ??= db;
    return db;
  };
  let store = await sqliteStore({ path, open });
  const indexes = () =>
    raw!.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'events'")
      .all().map((row) => (row as { name: string }).name).sort();
  try {
    assertEquals(indexes(), ["events_cause", "sqlite_autoindex_events_1"]);
    await store.indexPayloads!();
    assertEquals(indexes(), ["events_action", "events_cause", "sqlite_autoindex_events_1"]);
    const { epoch } = await store.open();
    await seed(store, epoch);
    await drop(store, epoch, new Date(Date.now() + DAY).toISOString());
    const sweep = statements.find((sql) => sql.startsWith("UPDATE") && sql.includes("dropped"))!;
    const plan = raw!.prepare(`EXPLAIN QUERY PLAN ${sweep}`).all()
      .map((row) => (row as { detail: string }).detail);
    assert(
      plan.some((step) => step.includes("USING INDEX events_action")),
      plan.join("\n"),
    );
    assert(!plan.some((step) => /^SCAN events\b/.test(step)), plan.join("\n"));
    // Opened again, it keeps it; asked again, it changes nothing.
    await store.close();
    raw = undefined;
    store = await sqliteStore({ path, open });
    await store.indexPayloads!();
    assertEquals(indexes(), ["events_action", "events_cause", "sqlite_autoindex_events_1"]);
  } finally {
    await store.close();
  }
});

test("pglite: the sweep reads its index, made only when asked, and again if left invalid", async () => {
  const pool = await postgresPool({ url: ":memory:" });
  const statements: string[] = [];
  const schema = "retained";
  const open = () => postgresStore({ pool, schema, trace: (sql) => statements.push(sql) });
  const indexdef = async () =>
    (await pool.reads.query(
      "SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND indexname = 'events_action'",
      [schema],
    )).rows.map((row) => String(row.indexdef));
  const valid = async () =>
    (await pool.reads.query(
      `SELECT x.indisvalid AS valid FROM pg_index x JOIN pg_class c ON c.oid = x.indexrelid ` +
        `JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND ` +
        `c.relname = 'events_action'`,
      [schema],
    )).rows.map((row) => row.valid);
  let store = await open();
  try {
    assertEquals(await indexdef(), []);
    await store.indexPayloads!();
    const [made] = await indexdef();
    assertStringIncludes(made, "(tenant, ((data ->> 'action'::text)), at)");
    assertStringIncludes(made, "'action.started'");
    assertStringIncludes(made, "IS NULL");
    const { epoch } = await store.open();
    await seed(store, epoch);
    const before = new Date(Date.now() + DAY).toISOString();
    await drop(store, epoch, before);
    const sweep = statements.find((sql) => sql.startsWith("UPDATE") && sql.includes("dropped"))!;
    // Tables this small read faster whole: asked to read no table whole, it reads the index.
    await pool.writes.query("SET enable_seqscan = off");
    const plan = (await pool.writes.query(`EXPLAIN ${sweep}`, [["a"], before, 100])).rows
      .map((row) => String(Object.values(row)[0])).join("\n");
    await pool.writes.query("RESET enable_seqscan");
    assertStringIncludes(plan, "events_action");
    // A build cut short leaves it invalid, which the planner never reads: it's made again.
    await pool.writes.query(
      `UPDATE pg_index SET indisvalid = false WHERE indexrelid = '"${schema}".events_action'::regclass`,
    );
    await store.close();
    forget(pool, schema);
    store = await open();
    assertEquals(await valid(), [false]);
    await store.indexPayloads!();
    assertEquals(await valid(), [true]);
    assertEquals(await indexdef(), [made]);
    // Gone, it's made again too.
    await pool.writes.query(`DROP INDEX "${schema}".events_action`);
    await store.close();
    forget(pool, schema);
    store = await open();
    await store.indexPayloads!();
    assertEquals(await indexdef(), [made]);
  } finally {
    await store.close();
    await pool.close();
  }
});

test("pglite: a tenant's sweep leaves another's calls in the same schema as they were", async () => {
  const pool = await postgresPool({ url: ":memory:" });
  const [mine, theirs] = await Promise.all(
    ["mine", "theirs"].map((tenant) => postgresStore({ pool, schema: "shared", tenant })),
  );
  try {
    const epochs = [(await mine.open()).epoch, (await theirs.open()).epoch];
    await seed(mine, epochs[0]);
    await seed(theirs, epochs[1]);
    const was = await theirs.events(0);
    const result = await drop(mine, epochs[0], new Date(Date.now() + DAY).toISOString());
    assertEquals(result.dropped, 5);
    assertEquals(await theirs.events(0), was);
  } finally {
    await mine.close();
    await theirs.close();
    await pool.close();
  }
});

test("sqlite: an owner makes the sweep's index only when some Action has retain", async () => {
  const path = tempFile(".sqlite");
  const index = async () => {
    const store = await sqliteStore({ path });
    try {
      return (await store.inspect!(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'events_action'",
      )).length;
    } finally {
      await store.close();
    }
  };
  const kept = defineFeature({
    name: "kept",
    actions: { "note.keep": defineAction({ input: text, run: () => null }) },
  });
  // No Action retained: nothing sweeps, and the log never pays for the index.
  const quiet = manualClock(Date.now());
  const forGood = await createRuntime({
    store: await sqliteStore({ path }),
    features: [kept],
    clock: quiet,
  });
  await forGood.call("note.keep", { text: "a" });
  quiet.advance(DAY);
  await forGood.idle();
  await forGood.close();
  assertEquals(await index(), 0);
  // The app's default retains them: the first sweep makes it.
  const clock = manualClock(Date.now());
  const app = await createRuntime({
    store: await sqliteStore({ path }),
    features: [kept],
    retain: "30d",
    clock,
  });
  clock.advance(1);
  await app.idle();
  await app.close();
  assertEquals(await index(), 1);
});
