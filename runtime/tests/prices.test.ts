/**
 * Price rules: what an event is charged for, set as it's saved, whichever way
 * it comes: a document's change, an Action's end, a job's use, an executor
 * lost, in one statement or a transaction. Once is once; what can't be worked
 * out never stops the save; a rule and what it prices may be saved together;
 * and nobody but its own grant writes one. On memory, SQLite and PostgreSQL.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createOwner,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  type Formula,
  grant,
  type PriceRule,
  type Runtime,
  type Store,
  type UsageEntry,
} from "../mod.ts";
import { fieldsIn, worth } from "../formula.ts";
import { createExecutor } from "../executor.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { env, tempFile, test, TEST_ACTOR, testWho } from "../../testing/mod.ts";

type Row = UsageEntry & { _id: string; event: string; clashes?: string[] };
type Card = {
  _id: string;
  board: string;
  column: string;
  pages?: unknown;
  [field: string]: unknown;
};

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** A store each opening finds again as it was left. */
type Kept = { open(): Promise<Store>; done(): Promise<void> };
const STORES: Record<string, () => Promise<Kept>> = {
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
        const schema = `prices_${crypto.randomUUID().slice(0, 8)}`;
        return {
          open: () => postgresStore({ pool, schema, tenant: "org" }),
          done: () => pool.close(),
        };
      },
    }
    : {}),
};

const ana: Actor = { kind: "person", id: "ana" };
const agent = (id: string): Actor => ({ kind: "agent", id, in: "s1", for: ana });
const open = { type: "object", properties: {}, additionalProperties: true } as const;
const anyone = () => true;

/** What a document finished on the board `jobs` is, made there or moved there. */
const done = {
  "doc.board": "jobs",
  "doc.column": "done",
  $or: [{ changed: { $exists: false } }, { changed: "column" }],
};
const rule = (name: string, said: Partial<PriceRule>): PriceRule => ({
  _id: `reviews@s1/${name}`,
  plugin: "reviews",
  install: "reviews@s1",
  space: "s1",
  order: 0,
  installedAt: "2026-01-01T00:00:00.000Z",
  ...said,
});
const finished = rule("finished", {
  on: ["card.created", "card.updated"],
  where: done,
  once: "doc._id",
  price: 5,
});
const cheap = rule("ai", {
  use: { "tags.agent": { $in: ["reader", "checker"] } },
  price: 0,
  order: 1,
});

/** Events with usage a Processor heard, by type. */
let heard: string[] = [];

const shop = defineFeature({
  name: "shop",
  collections: {
    usage: { from: "usage", schema: open },
    priceRule: defineCollection({ prices: "plugins", schema: open }),
    card: defineCollection({ schema: open, private: ["secret"] }),
  },
  // A careless rule: everything's everyone's.
  guard: () => ({}),
  events: { "order.paid": { schema: open }, "usage.corrected": { schema: open } },
  actions: {
    add: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, card) => ctx.db.collection("card").insertOne(card as Card),
    }),
    set: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, input) => {
        const { id, ...set } = input as { id: string };
        return ctx.db.collection("card").updateOne({ _id: id }, { $set: set });
      },
    }),
    // The same in a transaction, which may give up after.
    move: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, input) =>
        ctx.transaction(async (tx) => {
          const { id, to, fail } = input as { id: string; to: string[]; fail?: boolean };
          for (const column of to) {
            await tx.db.collection("card").updateOne({ _id: id }, { $set: { column } });
          }
          if (fail) throw new Error("changed its mind");
        }),
    }),
    all: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, input) => ctx.db.collection("card").updateMany({}, { $set: input }),
    }),
    drop: defineAction({
      input: open,
      run: (ctx, input) => ctx.db.collection("card").deleteOne({ _id: (input as Card)._id }),
    }),
    step: defineAction({
      allow: anyone,
      input: open,
      run: async (ctx, input) => {
        const { fail, wait } = input as { fail?: boolean; wait?: boolean };
        ctx.use({
          type: "llm",
          subject: "maker/one",
          quantities: { input: 1000 },
          cost: 0.3,
          price: 0.375,
          costs: { input: 0.3 },
          prices: { input: 0.375 },
          saved: { cost: 0.1, price: 0.2 },
          rated: { cost: "catalog", price: "app" },
        });
        ctx.use({ type: "llm", subject: "maker/one", quantities: {}, failed: true });
        if (fail) throw new Error("no");
        if (wait) await new Promise(() => {});
      },
    }),
    pay: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, input) => {
        const { id, usage, ...data } = input as { id?: string; usage?: never[] };
        return ctx.emit("order.paid", data, { ...(id ? { id } : {}), ...(usage ? { usage } : {}) });
      },
    }),
    refund: defineAction({
      input: open,
      run: (ctx, input) => {
        const { entry } = input as { entry: string };
        return ctx.emit("usage.corrected", {}, {
          id: `corrects:${entry}`,
          usage: [{ type: "plugin", subject: "x", quantities: {}, price: -5, corrects: entry }],
        });
      },
    }),
    // Rules as an install writes them, and in one transaction with what they price.
    rules: defineAction({
      input: open,
      run: async (ctx, input) => {
        const { put = [], drop = [], card } = input as {
          put?: PriceRule[];
          drop?: string[];
          card?: Card;
        };
        await ctx.as(grant("plugins")).transaction(async (tx) => {
          const all = tx.db.collection<Omit<PriceRule, "_id">>("priceRule");
          for (const { _id, ...one } of put) await all.replaceOne({ _id }, one, { upsert: true });
          for (const _id of drop) await all.deleteOne({ _id });
          if (card) await tx.db.collection<Card>("card").insertOne(card);
        });
      },
    }),
    // A feature that writes whatever it's told, as whoever asked, or as a grant of its own.
    put: defineAction({
      allow: anyone,
      input: open,
      run: (ctx, input) => {
        const { into, doc, as } = input as { into: string; doc: { _id: string }; as?: string };
        const db = as ? ctx.as(grant(as)).db : ctx.db;
        return db.collection(into).insertOne(doc);
      },
    }),
    peek: defineAction({
      allow: anyone,
      record: false,
      input: open,
      run: (ctx, input) => ctx.db.collection((input as { from: string }).from).find({}),
    }),
    embed: defineAction({
      record: false,
      run: (ctx) =>
        ctx.use({ type: "embeddings", subject: "maker/e", quantities: {}, price: 0.01 }),
    }),
  },
  processors: {
    hears: {
      on: "*",
      where: { usage: { $exists: true } },
      run: (_ctx, event) => void heard.push(event.type),
    },
    breaks: {
      on: "order.paid",
      where: { broken: true },
      run: () => {
        throw new Error("no");
      },
    },
    // Work no Action records: `job.used`.
    indexes: { on: "card.deleted", run: (ctx) => ctx.call("embed", {}) },
  },
});

const uses = async (rt: Runtime, filter: Record<string, unknown> = {}) =>
  (await rt.call<Row[]>("peek", { from: "usage" }))
    .filter((one) => Object.entries(filter).every(([key, value]) => one[key] === value));
const charged = async (rt: Runtime) =>
  (await uses(rt)).filter((one) => one.type === "plugin").map((one) => one.price);

const each = (
  name: string,
  fn: (rt: Runtime, store: Store, kept: Kept) => Promise<Runtime | void>,
) => {
  for (const [store, make] of Object.entries(STORES)) {
    test(`${store}: ${name}`, async () => {
      const kept = await make();
      const at = await kept.open();
      heard = [];
      const rt = await createRuntime({ store: at, features: [shop, testWho], warn: false });
      let last: Runtime | void = rt;
      try {
        last = await fn(rt, at, kept) ?? rt;
      } finally {
        await last!.close();
        await kept.done();
      }
    });
  }
};

each(
  "a card finished has its price on its own event, once, however it's moved",
  async (rt, store, kept) => {
    await rt.call("rules", { put: [finished] });
    await rt.call("add", { _id: "c1", board: "jobs", column: "todo" }, { actor: agent("mover") });
    assertEquals(await charged(rt), []);
    await rt.call("set", { id: "c1", column: "done" }, { actor: agent("mover") });
    const [entry] = await uses(rt);
    assertEquals({ ...entry, _id: "", event: "", at: "" }, {
      _id: "",
      event: "",
      at: "",
      type: "plugin",
      subject: "reviews@s1/finished",
      quantities: { count: 1 },
      cost: 0,
      price: 5,
      rule: "reviews@s1/finished",
      rated: { cost: "rule", price: "rule" },
      tags: { agent: "mover", person: "ana", space: "s1", plugin: "reviews", purpose: "card" },
    });
    const event = (await store.events(0)).find((e) => e.id === entry.event)!;
    assertEquals([event.type, event.data.changed], ["card.updated", ["column"]]);
    assertEquals("usage" in event.data, false);

    // Back and forth, in a transaction too; and another field while it's there.
    await rt.call("set", { id: "c1", column: "todo" });
    await rt.call("set", { id: "c1", column: "done" });
    await rt.call("move", { id: "c1", to: ["todo", "done", "todo", "done"] });
    await rt.call("set", { id: "c1", title: "New" });
    assertEquals(await charged(rt), [5]);
    // Made straight there, and another board's.
    await rt.call("add", { _id: "c2", board: "jobs", column: "done" });
    await rt.call("add", { _id: "c3", board: "other", column: "done" });
    assertEquals(await charged(rt), [5, 5]);
    await rt.idle();
    assertEquals(heard, ["card.updated", "card.created"]);

    // The same after a restart.
    await rt.close();
    const again = await createRuntime({ store: await kept.open(), features: [shop], warn: false });
    await again.call("set", { id: "c1", column: "todo" });
    await again.call("set", { id: "c1", column: "done" });
    assertEquals(await charged(again), [5, 5]);
    await again.call("add", { _id: "c4", board: "jobs", column: "done" });
    assertEquals(await charged(again), [5, 5, 5]);
    return again;
  },
);

each("a save undone charges nothing, and what it claimed is free again", async (rt) => {
  await rt.call("rules", { put: [finished] });
  await rt.call("add", { _id: "c1", board: "jobs", column: "todo" });
  await assertRejects(() => rt.call("move", { id: "c1", to: ["done"], fail: true }));
  assertEquals(await charged(rt), []);
  await rt.call("move", { id: "c1", to: ["done"] });
  assertEquals(await charged(rt), [5]);
});

each("many at once are each charged once, and one moved by many at once is too", async (rt) => {
  await rt.call("rules", { put: [finished] });
  await Promise.all(
    ["a", "b", "c"].map((_id) => rt.call("add", { _id, board: "jobs", column: "done" })),
  );
  assertEquals(await charged(rt), [5, 5, 5]);
  await rt.call("add", { _id: "d", board: "jobs", column: "todo" });
  await Promise.all(
    Array.from(
      { length: 8 },
      (_, i) => rt.call("move", { id: "d", to: i % 2 ? ["todo", "done"] : ["done"] }),
    ),
  );
  assertEquals(await charged(rt), [5, 5, 5, 5]);
  // One write that moves many.
  await rt.call("all", { column: "todo" });
  for (const _id of ["e", "f"]) await rt.call("add", { _id, board: "jobs", column: "todo" });
  await rt.call("all", { column: "done" });
  assertEquals((await charged(rt)).length, 6);
});

each("AI at no price keeps its cost, and other agents' is as it was", async (rt) => {
  await rt.call("rules", { put: [cheap] });
  await rt.call("step", {}, { actor: agent("reader") });
  await rt.call("step", {}, { actor: agent("stranger") });
  await assertRejects(() => rt.call("step", { fail: true }, { actor: agent("checker") }));
  const [reader, , stranger, , checker, failed] = await uses(rt);
  const { _id, event: _, at: __, ...kept } = reader;
  assertEquals(kept, {
    type: "llm",
    subject: "maker/one",
    quantities: { input: 1000 },
    cost: 0.3,
    costs: { input: 0.3 },
    saved: { cost: 0.1 },
    price: 0,
    rated: { cost: "catalog", price: "rule" },
    rule: "reviews@s1/ai",
    tags: { agent: "reader", person: "ana", space: "s1", plugin: "reviews" },
  });
  assertEquals([stranger.price, stranger.rule, stranger.tags!.plugin], [
    0.375,
    undefined,
    undefined,
  ]);
  assertEquals([stranger.prices, stranger.saved], [{ input: 0.375 }, { cost: 0.1, price: 0.2 }]);
  assertEquals([checker.price, checker.cost], [0, 0.3]);
  // One that failed saying nothing of how much is nobody's to price.
  assertEquals([failed.failed, failed.rule, failed.price], [true, undefined, undefined]);
});

each(
  "formulas come to their amounts, and one that can't is unpriced and stops nothing",
  async (rt) => {
    const paged = (price: Formula, more: Partial<PriceRule> = {}) =>
      rule("paged", { on: "card.created", where: { "doc.board": "p" }, price, ...more });
    const costing = async (price: Formula, pages: unknown, more?: Partial<PriceRule>) => {
      await rt.call("rules", { put: [paged(price, more)] });
      const _id = crypto.randomUUID();
      await rt.call("add", {
        _id,
        board: "p",
        column: "x",
        ...(pages === undefined ? {} : { pages }),
      });
      const cards = await rt.call<Card[]>("peek", { from: "card" });
      assert(cards.some((card) => card._id === _id));
      const { cost, price: is, unpriced } = (await uses(rt)).at(-1)!;
      return [cost, is, unpriced];
    };
    const each: Formula = { $add: [5, { $multiply: ["$doc.pages", 0.4] }] };
    assertEquals(await costing(5, undefined), [0, 5, undefined]);
    assertEquals(await costing(each, 12), [0, 9.8, undefined]);
    for (const pages of [undefined, "", "12", null, -1, [12], { n: 12 }, true]) {
      assertEquals(await costing(each, pages), [0, undefined, ["price"]]);
    }
    // The most it may be; and past what a number holds.
    assertEquals(await costing(each, 1000, { max: 20 }), [0, 20, undefined]);
    assertEquals(await costing({ $multiply: ["$doc.pages", 1e300] }, 1e300, { max: 20 }), [
      0,
      undefined,
      ["price"],
    ]);
    // Its cost, where the rule says; one it can't tell is none.
    assertEquals(await costing(each, 10, { cost: { $multiply: ["$doc.pages", 0.1] } }), [
      1,
      9,
      undefined,
    ]);
    assertEquals(await costing(3, "x", { cost: "$doc.pages" }), [undefined, 3, ["cost"]]);

    const using = async (said: Partial<PriceRule>) => {
      await rt.call("rules", { put: [rule("ai", { use: { type: "llm" }, ...said })] });
      await rt.call("step", {}, { actor: agent("reader") });
      const { cost, price, costs, unpriced } = (await uses(rt)).at(-2)!;
      return [cost, price, costs, unpriced];
    };
    const parts = { input: 0.3 };
    assertEquals(await using({ price: 0 }), [0.3, 0, parts, undefined]);
    assertEquals(await using({ price: { $multiply: ["$price", 0.8] } }), [
      0.3,
      0.3,
      parts,
      undefined,
    ]);
    assertEquals(await using({ price: { $multiply: ["$use.quantities.input", 0.001] } }), [
      0.3,
      1,
      parts,
      undefined,
    ]);
    assertEquals(await using({ price: { $multiply: ["$cost", 2] }, cost: 0.1 }), [
      0.1,
      0.6,
      undefined,
      undefined,
    ]);
    assertEquals(await using({ price: "$use.quantities.pages" }), [
      0.3,
      undefined,
      parts,
      ["price"],
    ]);
    // A cost that can't be told leaves the one that's known.
    assertEquals(await using({ cost: "$use.quantities.pages" }), [
      0.3,
      0.375,
      undefined,
      undefined,
    ]);
  },
);

each("what wasn't charged claims nothing: put right, it's charged", async (rt) => {
  await rt.call("rules", { put: [{ ...finished, price: "$doc.pages" }] });
  await rt.call("add", { _id: "c1", board: "jobs", column: "done" });
  await rt.call("set", { id: "c1", column: "todo", pages: 7 });
  await rt.call("set", { id: "c1", column: "done" });
  await rt.call("move", { id: "c1", to: ["todo", "done"] });
  assertEquals(await charged(rt), [undefined, 7]);
  // With nothing to tell it by, it isn't charged for either.
  await rt.call("rules", { put: [{ ...finished, once: "doc.order" }] });
  await rt.call("add", { _id: "c2", board: "jobs", column: "done" });
  const last = (await uses(rt)).at(-1)!;
  assertEquals([last.price, last.unpriced], [undefined, ["price"]]);
});

each(
  "a rule changed is another price from then on, and only then read again",
  async (rt, store) => {
    await rt.call("rules", { put: [finished] });
    await rt.call("add", { _id: "c0", board: "jobs", column: "done" });
    let reads = 0;
    const counted = async (work: () => Promise<unknown>) => {
      const { transaction, find } = store;
      const from = (name: string) => void (name === "priceRule" && reads++);
      store.find = (name, ...rest) => (from(name), find(name, ...rest));
      store.transaction = (epoch, run, options) =>
        transaction(
          epoch,
          (tx) => run({ ...tx, find: (name, ...rest) => (from(name), tx.find(name, ...rest)) }),
          options,
        );
      reads = 0;
      await work();
      Object.assign(store, { transaction, find });
      return reads;
    };
    assertEquals(
      await counted(async () => {
        for (let i = 1; i <= 20; i++) {
          await rt.call("add", { _id: `c${i}`, board: "jobs", column: "x" });
        }
      }),
      0,
    );
    await rt.call("rules", { put: [{ ...finished, price: 9 }] });
    assert(
      await counted(() => rt.call("add", { _id: "d1", board: "jobs", column: "done" })) <= 1,
    );
    assertEquals(await charged(rt), [5, 9]);
    await rt.call("rules", { drop: [finished._id] });
    await rt.call("add", { _id: "d2", board: "jobs", column: "done" });
    assertEquals(await charged(rt), [5, 9]);
    // Back, as a plugin installed again is: what it charged for before stays charged.
    await rt.call("rules", { put: [finished] });
    await rt.call("move", { id: "d1", to: ["x", "done"] });
    assertEquals(await charged(rt), [5, 9]);
  },
);

each("a rule prices what's saved with it, from the moment it's there", async (rt) => {
  await rt.call("rules", { put: [finished], card: { _id: "c1", board: "jobs", column: "done" } });
  assertEquals(await charged(rt), [5]);
  await rt.call("rules", {
    put: [{ ...finished, price: 6 }],
    card: { _id: "c2", board: "jobs", column: "done" },
  });
  assertEquals(await charged(rt), [5, 6]);
  await rt.call("rules", {
    drop: [finished._id],
    card: { _id: "c3", board: "jobs", column: "done" },
  });
  assertEquals(await charged(rt), [5, 6]);
});

each("of two that match, the first installed wins, then the first in its list", async (rt) => {
  const large = rule("large", {
    on: ["card.created"],
    where: { "doc.board": "jobs", "doc.pages": { $gt: 100 } },
    price: 50,
  });
  const late = (name: string, said: Partial<PriceRule>) => ({
    ...rule(name, said),
    _id: `later@s1/${name}`,
    plugin: "later",
    install: "later@s1",
    installedAt: "2026-02-01T00:00:00.000Z",
  });
  await rt.call("rules", {
    put: [
      late("any", { on: "card.created", price: 1 }),
      { ...finished, order: 1 },
      large,
      { ...cheap, order: 2 },
      late("agents", { use: { type: "llm" }, price: 3 }),
    ],
  });
  await rt.call("add", { _id: "c1", board: "jobs", column: "done", pages: 200 });
  await rt.call("add", { _id: "c2", board: "jobs", column: "done", pages: 2 });
  await rt.call("add", { _id: "c3", board: "x", column: "done" });
  await rt.call("step", {}, { actor: agent("reader") });
  await rt.call("step", {}, { actor: agent("stranger") });
  assertEquals(
    (await uses(rt)).filter((one) => !one.failed).map((one) => [one.price, one.rule, one.clashes]),
    [
      [50, "reviews@s1/large", ["later@s1/any"]],
      [5, "reviews@s1/finished", ["later@s1/any"]],
      [1, "later@s1/any", undefined],
      [0, "reviews@s1/ai", ["later@s1/agents"]],
      [3, "later@s1/agents", undefined],
    ],
  );
});

each("an event sent again is priced once, and claims nothing for a rule made since", async (rt) => {
  const paid = rule("paid", { on: "order.paid", once: "order", price: 2 });
  await rt.call("pay", { id: "o1", order: "a" });
  await rt.call("rules", { put: [paid] });
  // Already on record, with no price: it stays so, and its value is still to be charged for.
  await rt.call("pay", { id: "o1", order: "a" });
  assertEquals(await charged(rt), []);
  await rt.call("pay", { id: "o2", order: "a" });
  await rt.call("pay", { id: "o2", order: "a" });
  await rt.call("pay", { id: "o3", order: "a" });
  assertEquals(await charged(rt), [2]);
  // Without `once`, each event is one charge, sent twice or not.
  await rt.call("rules", { put: [{ ...paid, once: undefined }] });
  for (const id of ["o4", "o4", "o5"]) await rt.call("pay", { id, order: "a" });
  assertEquals(await charged(rt), [2, 2, 2]);
});

each("corrections are never priced, and a refund leaves its card charged for", async (rt) => {
  await rt.call("rules", {
    put: [
      finished,
      rule("all", { on: "usage.corrected", price: 9, order: 1 }),
      rule("each", { use: { type: "plugin" }, price: 9, order: 2 }),
    ],
  });
  await rt.call("add", { _id: "c1", board: "jobs", column: "done" });
  const [entry] = await uses(rt);
  await rt.call("refund", { entry: entry._id });
  await rt.call("refund", { entry: entry._id });
  await rt.call("move", { id: "c1", to: ["todo", "done"] });
  assertEquals((await uses(rt)).map((one) => [one.price, one.rule]), [
    [5, finished._id],
    [-5, undefined],
  ]);
  // Nor one on an event of another type.
  await rt.call("pay", {
    usage: [{ type: "plugin", subject: "x", quantities: {}, price: -1, corrects: entry._id }],
  });
  assertEquals((await uses(rt)).at(-1)!.price, -1);
});

each("a filter reads large values as given, and never a private field", async (rt) => {
  const text = "word ".repeat(10_000);
  await rt.call("rules", {
    put: [
      rule("long", { on: ["card.created", "card.updated"], where: { "doc.text": text }, price: 1 }),
      rule("secret", { on: "card.created", where: { "doc.secret": "key" }, price: 2, order: 1 }),
      rule("open", { on: "card.created", where: { "doc.secret": { $exists: true } }, price: 3 }),
      rule("sent", { on: "order.paid", where: { text }, once: "text", price: 4 }),
    ],
  });
  await rt.call("add", { _id: "c1", text });
  await rt.call("set", { id: "c1", pages: 2 });
  await rt.call("add", { _id: "c2", secret: "key" });
  await rt.call("pay", { text });
  await rt.call("pay", { text });
  assertEquals(await charged(rt), [1, 1, 4]);
});

each(
  "what no Action records is priced on its `job.used`, and a call on how it ended",
  async (rt, store) => {
    await rt.call("rules", {
      put: [
        rule("index", { use: { type: "embeddings" }, price: 0 }),
        rule("fails", { on: "action.failed", where: { action: "step" }, once: "action", price: 1 }),
      ],
    });
    await rt.call("add", { _id: "c1" });
    await rt.call("drop", { _id: "c1" });
    await rt.idle();
    const [indexed] = await uses(rt);
    assertEquals([indexed.type, indexed.price, indexed.rule], [
      "embeddings",
      0,
      "reviews@s1/index",
    ]);
    assertEquals((await store.events(0)).find((e) => e.usage)!.type, "job.used");
    for (let i = 0; i < 2; i++) await assertRejects(() => rt.call("step", { fail: true }));
    assertEquals(await charged(rt), [1]);
    // And one the owner writes itself: a Processor's failure.
    await rt.call("rules", { put: [rule("broken", { on: "processor.failed", price: 2 })] });
    await rt.call("pay", { broken: true });
    await rt.idle();
    assertEquals(await charged(rt), [1, 2]);
  },
);

each("only its grant writes a rule, and only the system reads one", async (rt) => {
  const doc = { ...finished, _id: "mine" };
  const refused = (work: () => Promise<unknown>) => assertRejects(work, Error, "holds price rules");
  // Through a feature's own generic write, as anyone; and as another grant.
  await refused(() => rt.call("put", { into: "priceRule", doc }, { actor: ana }));
  await refused(() => rt.call("put", { into: "priceRule", doc }, { actor: agent("reader") }));
  await refused(() => rt.call("put", { into: "priceRule", doc, as: "memory" }, { actor: ana }));
  await refused(() => rt.call("peek", { from: "priceRule" }, { actor: ana }));
  // Nor what they charged for, whoever it is.
  await assertRejects(() => rt.call("put", { into: "sys.once", doc: { _id: "x" } }));
  // Nor directly, though this app's guard opens every collection.
  const outside = (method: string, path: string, body?: unknown) =>
    rt.fetch(
      new Request(`http://localhost/api/collections/${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
        headers: { "content-type": "application/json", [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
  await rt.call("put", { into: "priceRule", doc, as: "plugins" });
  assertEquals((await outside("POST", "card", { _id: "c0", board: "x" })).status, 201);
  // Who follows the app's events hears of cards, and never of rules.
  const feed = (await outside("GET", "../events")).body!.pipeThrough(new TextDecoderStream())
    .getReader();
  const said: string[] = [];
  const listening = (async () => {
    for (;;) {
      const { value, done } = await feed.read().catch(() => ({ value: undefined, done: true }));
      if (done || value === undefined) return;
      said.push(value);
    }
  })();
  await rt.call("rules", { put: [{ ...finished, cost: 4321 }] });
  await rt.call("add", { _id: "heard", board: "x" });
  while (!said.join("").includes("heard")) await new Promise((r) => setTimeout(r, 5));
  assert(!said.join("").includes("priceRule") && !said.join("").includes("4321"), said.join(""));
  await feed.cancel();
  await listening;
  await rt.call("rules", { drop: [finished._id] });
  const tries: [string, string, unknown?][] = [
    ["GET", "priceRule"],
    ["GET", "priceRule/mine"],
    ["POST", "priceRule", { ...doc, _id: "other" }],
    ["PATCH", "priceRule/mine", { price: 0 }],
    ["PUT", "priceRule/mine", { ...doc, price: 0 }],
    ["DELETE", "priceRule/mine"],
    ["GET", "sys.once"],
    ["DELETE", "sys.once/mine:c1"],
  ];
  for (const [method, path, body] of tries) {
    const { status } = await outside(method, path, body);
    assert(status === 403 || status === 404, `${method} ${path}: ${status}`);
  }
  await rt.call("add", { _id: "c1", board: "jobs", column: "done" });
  assertEquals(await charged(rt), [5]);
});

each("a rule that isn't one is left out, and the rest apply", async (rt) => {
  await rt.call("rules", {
    put: [
      rule("nothing", { price: 1 }),
      rule("odd", { on: "card.created", where: { "doc.x": { $near: 1 } }, price: 1 }),
      rule("list", { on: "card.created", where: { $or: 3 } as never, price: 1 }),
      rule("sum", { on: "card.created", price: { $sum: [1] } as never, order: 5 }),
    ],
  });
  await rt.call("add", { _id: "c1", board: "jobs", column: "done" });
  const [entry, ...more] = await uses(rt);
  assertEquals([entry.rule, entry.unpriced, more.length], ["reviews@s1/sum", ["price"], 0]);
});

for (const [store, make] of Object.entries(STORES)) {
  test(`${store}: a call whose executor is lost is priced as it ends on record, once`, async () => {
    const kept = await make();
    const transport = { type: "in-process", config: { topic: crypto.randomUUID() } } as const;
    const owner = await createOwner({
      store: await kept.open(),
      transports: [transport],
      features: [shop],
      warn: false,
    });
    const executor = () => createExecutor({ features: [shop], transport });
    const first = executor();
    try {
      await owner.call("rules", {
        put: [rule("fails", { on: "action.failed", where: { action: "step" }, price: 1 })],
      });
      const waiting = owner.call("step", { wait: true });
      await new Promise((r) => setTimeout(r, 100));
      await first.stop();
      await assertRejects(() => waiting);
      const second = executor();
      const found = await owner.call("peek", { from: "usage" }) as Row[];
      assertEquals(found.map((one) => [one.rule, one.price]), [["reviews@s1/fails", 1]]);
      await second.stop();
    } finally {
      await owner.close();
      await kept.done();
    }
  });
}

if (POSTGRES) {
  test("postgres: orgs that share their tables have rules, cards and charges of their own", async () => {
    const pool = await postgresPool({ url: POSTGRES });
    const schema = `prices_${crypto.randomUUID().slice(0, 8)}`;
    const org = async (tenant: string) =>
      await createRuntime({
        store: await postgresStore({ pool, schema, tenant }),
        features: [shop],
        warn: false,
      });
    const [one, two, none] = [await org("one"), await org("two"), await org("none")];
    try {
      await one.call("rules", { put: [finished] });
      await two.call("rules", { put: [{ ...finished, price: 7 }] });
      await Promise.all(
        [one, two, none, one, two].map((rt, i) =>
          rt.call("add", { _id: i < 3 ? "c1" : "c2", board: "jobs", column: "done" })
        ),
      );
      assertEquals(
        [await charged(one), await charged(two), await charged(none)],
        [[5, 5], [7, 7], []],
      );
      await one.call("rules", { drop: [finished._id] });
      await two.call("add", { _id: "c3", board: "jobs", column: "done" });
      assertEquals(await charged(two), [7, 7, 7]);
    } finally {
      for (const rt of [one, two, none]) await rt.close();
      await pool.close();
    }
  });
}

test("a collection of price rules is a stored one, and names the grant that writes it", async () => {
  const starts = (def: Record<string, unknown>) =>
    createRuntime({
      store: memoryStore(),
      features: [{ name: "x", collections: { mine: { schema: open, ...def } } }],
      warn: false,
    });
  for (
    const more of [{ prices: "" }, { prices: "x", records: true }, { prices: "x", durable: false }]
  ) {
    await assertRejects(async () => await starts(more), Error, "price rules");
  }
  await (await starts({ prices: "x" })).close();
});

test("a formula is worked out to a millionth of a cent, or not at all", () => {
  const read = (path: string) => ({ a: 3, b: "3", big: 1e308 } as Record<string, unknown>)[path];
  const cases: [unknown, number | undefined][] = [
    [0, 0],
    [0.1 + 0.2, 0.3],
    [{ $add: [{ $multiply: ["$a", 0.1] }, 0.1] }, 0.4],
    ["$a", 3],
    ["a", undefined],
    ["$b", undefined],
    ["$c", undefined],
    [-1, undefined],
    [NaN, undefined],
    [Infinity, undefined],
    [{ $add: [5, -1] }, undefined],
    [{ $add: [] }, undefined],
    [{ $multiply: [] }, undefined],
    [{ $multiply: ["$big", 10] }, undefined],
    [{ $add: [1], $multiply: [2] }, undefined],
    [{ $subtract: [2, 1] }, undefined],
    [[1, 2], undefined],
    [null, undefined],
  ];
  for (const [formula, is] of cases) {
    assertEquals(worth(formula, read), is, JSON.stringify(formula));
  }
  assertEquals(fieldsIn({ $add: ["$a.b", { $multiply: [2, "$c"] }] }), ["a.b", "c"]);
});
