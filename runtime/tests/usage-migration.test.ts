/**
 * What was used, kept as documents until 1.0.0-rc.119, moves onto events as
 * the owner starts: once, all of it or nothing. A ledger of 400 days, with
 * uses from before every use had a price and adjustments, comes to the same
 * by day and agent; dates stay and the log goes on from its end; the old
 * documents and their totals go; and nobody hears a moved event. A day that
 * doesn't add up refuses the whole move and names the day. On memory, SQLite
 * and PostgreSQL.
 */
import { assert, assertAlmostEquals, assertEquals, assertRejects } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Store,
  type UsageEntry,
} from "../mod.ts";
import { moveUsage } from "../usage-migration.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { env, tempFile, test } from "../../testing/mod.ts";

const DAYS = 400;
const A_DAY = 5;
const FIRST = Date.parse("2025-11-15T00:00:00.000Z");
const AGENTS = ["east", "north", "south", "west"];

/** A use as the ledger kept it. */
type Old = Doc & {
  at: string;
  cost?: number;
  price?: number;
  kind?: string;
  rated?: { cost?: string; price?: string };
  tags?: Record<string, string>;
};

/** What the ledger charged: a use nothing had rated a price for, its cost. */
const priceOf = (old: Old) =>
  old.price ?? (old.kind !== "adjustment" && !old.rated?.price ? old.cost : undefined);

function ledger(): Old[] {
  return Array.from({ length: DAYS * A_DAY }, (_, i): Old => {
    const cost = Math.round(1e8 * (0.003 + (i % 97) / 7_919)) / 1e8;
    return {
      _id: `u${i}`,
      meter: i % 7 ? "llm" : "embeddings",
      subject: "openai/x",
      quantities: { input: 1_000 + i, output: i % 900 },
      cost,
      // One in 50 is from before every use had a price.
      ...(i % 50
        ? { price: Math.round(1e8 * cost / 0.8) / 1e8, rated: { cost: "app", price: "app" } }
        : { rated: { cost: "app" } }),
      tags: { agent: AGENTS[i % 4], person: `p${i % 9}` },
      at: new Date(FIRST + i * 86_400_000 / A_DAY).toISOString(),
    };
  }).concat([
    // What a rate changed later brought back.
    {
      _id: "a1",
      meter: "llm",
      subject: "openai/x",
      quantities: {},
      cost: -0.001,
      price: -0.00125,
      rated: { cost: "app", price: "app" },
      adjusts: "u1",
      kind: "adjustment",
      tags: { agent: "north" },
      at: "2026-02-01T10:00:00.000Z",
    },
    // Nothing priced it: still nothing does.
    {
      _id: "n1",
      meter: "tool",
      subject: "mine",
      quantities: { calls: 1 },
      rated: {},
      unpriced: ["cost", "price"],
      at: "2026-02-01T11:00:00.000Z",
    },
  ]);
}

type Sum = { n: number; cost: number; price: number };
const byDayAndAgent = (rows: Old[]) => {
  const sums = new Map<string, Sum>();
  for (const row of rows) {
    const key = `${row.at.slice(0, 10)} ${row.tags?.agent}`;
    const sum = sums.get(key) ?? { n: 0, cost: 0, price: 0 };
    sum.n++;
    sum.cost += row.cost ?? 0;
    sum.price += priceOf(row) ?? 0;
    sums.set(key, sum);
  }
  return sums;
};

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
type Opened = { open(): Promise<Store>; done(): Promise<void> };
const STORES: Record<string, () => Promise<Opened>> = {
  // One store, whatever opens it: it keeps what it has.
  memory: () => {
    const store = memoryStore();
    return Promise.resolve({ open: () => Promise.resolve(store), done: () => Promise.resolve() });
  },
  sqlite: () => {
    const path = tempFile();
    return Promise.resolve({ open: () => sqliteStore({ path }), done: () => Promise.resolve() });
  },
  ...(POSTGRES
    ? {
      postgres: async () => {
        const pool = await postgresPool({ url: POSTGRES });
        const schema = `moved_${crypto.randomUUID().slice(0, 8)}`;
        return {
          open: () => postgresStore({ pool, schema, tenant: "org" }),
          done: () => pool.close(),
        };
      },
    }
    : {}),
};

/** An app that reads what was used, and hears everything. */
const app = (heard: string[]) => {
  const schema = { type: "object", properties: { type: { type: "string" } } } as const;
  return defineFeature({
    name: "app",
    collections: {
      usage: { from: "usage", schema, queries: { all: (used) => used.find({}) } },
      usageRollup: { events: false, schema },
      usageClosed: { events: false, schema },
    },
    actions: {
      did: defineAction({
        run: (ctx) => ctx.use({ type: "llm", subject: "openai/x", quantities: {}, price: 1 }),
      }),
    },
    processors: {
      all: { on: "*", run: (_ctx, event) => void heard.push(event.type) },
      charged: {
        on: "*",
        where: { usage: { $exists: true } },
        start: "now",
        run: (_ctx, event) => void heard.push(`charged:${event.type}`),
      },
    },
  });
};

/** A store as an older release left it: some events, all heard, and the ledger beside them. */
async function before(store: Store, docs: Old[]) {
  const { epoch } = await store.open();
  await store.transaction(epoch, (tx) => {
    for (let i = 0; i < 20; i++) tx.emit({ id: `e${i}`, type: "old.done", data: { i } });
    return Promise.resolve();
  });
  await store.transaction(epoch, async (tx) => {
    await tx.insert("usage", docs);
    await tx.insert("usageRollup", [{ _id: "2025-11-15#0", type: "llm" }]);
    await tx.insert("usageClosed", [{ _id: "2025-11-15", records: 5 }]);
  }, { positions: { all: 20 } });
  return epoch;
}

const left = (store: Store) =>
  Promise.all(["usage", "usageRollup", "usageClosed"].map((name) => store.count(name)));

for (const [kind, make] of Object.entries(STORES)) {
  test(`the ledger moves onto events as the app starts, once, to the same totals (${kind})`, async () => {
    const { open, done } = await make();
    const docs = ledger();
    const had = byDayAndAgent(docs);
    try {
      const first = await open();
      await before(first, docs);
      await first.close();
      let heard: string[] = [];
      let runtime = await createRuntime({ store: await open(), features: [app(heard)] });
      await runtime.idle();
      assertEquals(heard, [], "nobody hears what happened before");

      const rows = await runtime.query<(UsageEntry & Doc & { event: string })[]>("usage.all");
      assertEquals(rows.length, docs.length);
      const has = byDayAndAgent(rows as unknown as Old[]);
      assertEquals([...has.keys()].sort(), [...had.keys()].sort());
      for (const [key, sum] of had) {
        assertEquals(has.get(key)!.n, sum.n, key);
        assertAlmostEquals(has.get(key)!.cost, sum.cost, 1e-12, key);
        assertAlmostEquals(has.get(key)!.price, sum.price, 1e-12, key);
      }
      // Each as it was, but for what it's called and who says its price.
      const of = (id: string) => rows.find((row) => row._id === `usage:${id}#0`)!;
      const { _id, event, ...entry } = of("u51");
      const { _id: id, meter, ...was } = docs[51];
      assertEquals([_id, event], [`usage:${id}#0`, `usage:${id}`]);
      assertEquals(entry as unknown, { ...was, type: meter });
      assertEquals([of("u50").price, of("u50").rated], [
        docs[50].cost,
        { cost: "app", price: "cost" },
      ]);
      assertEquals([of("a1").corrects, "adjusts" in of("a1"), "kind" in of("a1")], [
        "usage:u1#0",
        false,
        false,
      ]);
      assertEquals(of("n1").price, undefined);

      // What's used next goes after, and is heard.
      await runtime.call("did", {});
      await runtime.idle();
      assertEquals(heard.sort(), [
        "action.completed",
        "action.started",
        "charged:action.completed",
      ]);
      await runtime.close();

      // The log goes on from its end, and the documents are gone.
      const store = await open();
      const events = await store.events(0, 10_000);
      assertEquals(events.map((e) => e.seq), events.map((_, i) => i + 1), "no gap, no two alike");
      const moved = events.filter((e) => e.type === "usage.moved");
      assertEquals([events.findIndex((e) => e.type === "usage.moved"), moved.length], [
        20,
        docs.length,
      ]);
      assertEquals([moved[0].at, moved[0].data], [docs[0].at, {}]);
      assert(moved.every((e, i) => i === 0 || moved[i - 1].at <= e.at), "in the order they were");
      assertEquals(await left(store), [0, 0, 0]);
      const { epoch } = await store.open();
      assertEquals(await moveUsage(store, epoch), 0, "again: nothing to move");
      assertEquals((await store.events(0, 10_000)).length, events.length);
      await store.close();

      // A Processor's place is past them: none is read back, and none heard, at the next start.
      runtime = await createRuntime({ store: await open(), features: [app(heard = [])] });
      await runtime.idle();
      assertEquals(heard, []);
      await runtime.close();
    } finally {
      await done();
    }
  });

  test(`it holds some documents at a time, however many there are (${kind})`, async () => {
    const { open, done } = await make();
    const docs = ledger();
    try {
      const store = await open();
      const epoch = await before(store, docs);
      const read: number[] = [];
      const counted: Store = {
        ...store,
        transaction: (epoch, work, options) =>
          store.transaction(epoch, (tx) =>
            work({
              ...tx,
              find: async (...args) => {
                const found = await tx.find(...args);
                read.push(found.length);
                return found;
              },
            }), options),
      };
      assertEquals(await moveUsage(counted, epoch), docs.length);
      assertEquals([Math.max(...read), read.reduce((a, b) => a + b)], [1_000, docs.length]);
      await store.close();
    } finally {
      await done();
    }
  });

  test(`one wrong amount: nothing moves, the app doesn't start, and it says which day (${kind})`, async () => {
    const { open, done } = await make();
    const docs = ledger();
    try {
      const store = await open();
      await before(store, docs);
      // One amount read as another, by the least the ledger kept.
      const wrong: Store = {
        ...store,
        transaction: (epoch, work, options) =>
          store.transaction(epoch, (tx) =>
            work({
              ...tx,
              find: async (collection, filter, options) => {
                const found = await tx.find(collection, filter, options);
                const one = found.find((doc) => doc._id === "u777") as Old | undefined;
                if (one) one.price! += 1e-8;
                return found;
              },
            }), options),
      };
      const day = docs[777].at.slice(0, 10);
      await assertRejects(
        () => createRuntime({ store: wrong, features: [app([])] }),
        Error,
        `${day} doesn't add up`,
      );
      assertEquals(await left(store), [docs.length, 1, 1]);
      assertEquals((await store.events(0, 10_000)).length, 20);
      // Read right, it moves.
      const { epoch } = await store.open();
      assertEquals(await moveUsage(store, epoch), docs.length);
      assertEquals(await left(store), [0, 0, 0]);
      await store.close();
    } finally {
      await done();
    }
  });
}

test("a store with nothing to move is asked once, and an older release's later uses move too", async () => {
  const store = memoryStore();
  const { epoch } = await store.open();
  let asked = 0;
  const counted: Store = {
    ...store,
    findOne: (...args) => (asked++, store.findOne(...args)),
    transaction: () => Promise.reject(new Error("nothing to commit")),
  };
  assertEquals([await moveUsage(counted, epoch), asked], [0, 1]);
  const [one, two] = ledger();
  await store.transaction(epoch, (tx) => tx.insert("usage", [one]));
  assertEquals(await moveUsage(store, epoch), 1);
  // Rolled back to, it kept a document again.
  await store.transaction(epoch, (tx) => tx.insert("usage", [two]));
  assertEquals(await moveUsage(store, epoch), 1);
  assertEquals((await store.find("sys.usage")).map((row) => row.at), [one.at, two.at]);
});
