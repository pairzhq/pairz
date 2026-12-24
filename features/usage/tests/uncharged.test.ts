/**
 * What nobody was charged for: a price of 0 on what cost something, added up
 * from the events and the days closed with the same result, own keys and
 * corrections apart; whether a use would be charged for, as price rules and
 * the app's prices say before it's made; and who may ask.
 */
import { assertAlmostEquals, assertEquals, assertRejects } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  grant,
  type Store,
  type Use,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import usage from "../mod.ts";
import { env, tempFile, temporary, test } from "../../../testing/mod.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  ...(POSTGRES
    ? {
      postgres: () =>
        temporary(postgresStore({ url: POSTGRES, schema: `f_${crypto.randomUUID().slice(0, 8)}` })),
    }
    : {}),
};

const app = defineFeature({
  name: "app",
  resources: {
    price: { "m/free": { input: 0, output: 0 }, "m/some": { input: 0, output: 2 } },
  },
  actions: {
    "test.uses": defineAction({
      input: { type: "object" },
      run: (ctx, input) => (input as { uses: Use[] }).uses.forEach((one) => ctx.use(one)),
    }),
    // What the days closed say, made wrong: read, it shows.
    "test.tamper": defineAction({
      input: { type: "object", properties: { day: { type: "string" } } },
      run: (ctx, { day }) =>
        ctx.as().db.collection("usageClosed").updateOne({ _id: day }, { $inc: { uncharged: 100 } }),
    }),
  },
});

const one = (day: number, cost: number, price: number, more: Partial<Use> = {}): Use => ({
  type: "llm",
  subject: "m/a",
  quantities: { input: 10 },
  cost,
  price,
  at: `2026-10-${day}T12:00:00.000Z`,
  ...more,
});

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: what nobody was charged for, from the days closed and the events alike`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [usage, app] });
    const since = (from: string) => runtime.query<number>("usage.uncharged", { from });
    try {
      assertEquals(await since("2026-10-01T00:00:00.000Z"), 0);
      await runtime.call("test.uses", {
        uses: [
          one(10, 0.5, 0),
          one(10, 2, 2.5),
          one(11, 0.25, 0),
          // An own key's costs nothing; one that failed says nothing; a correction isn't a use.
          one(11, 0, 0),
          { type: "llm", subject: "m/a", quantities: {}, failed: true },
          one(12, 1, 0, { corrects: "e#0" }),
          one(12, 0.125, 0),
          one(13, 1, 0),
        ],
      });
      const totals: [string, number][] = [
        ["2026-10-01T00:00:00.000Z", 1.875],
        // From within a day, and from a day's start.
        ["2026-10-10T12:30:00.000Z", 1.375],
        ["2026-10-12T00:00:00.000Z", 1.125],
        ["2026-10-13T12:00:00.000Z", 1],
        ["2026-10-14T00:00:00.000Z", 0],
      ];
      for (const [from, cost] of totals) assertAlmostEquals(await since(from), cost, 1e-9, from);
      await runtime.call("usage.close", { through: "2026-10-12" });
      for (const [from, cost] of totals) assertAlmostEquals(await since(from), cost, 1e-9, from);
      await runtime.call("test.tamper", { day: "2026-10-11" });
      assertAlmostEquals(await since(totals[0][0]), 101.875, 1e-9, "days closed are read");
      await assertRejects(() =>
        runtime.query("usage.uncharged", { from: "2026-10-01" }, {
          actor: { kind: "person", id: "ana", staff: true },
        })
      );
    } finally {
      await runtime.close();
    }
  });
}

test("whether a use would be charged for: price rules first, then the app's prices", async () => {
  const charged = (runtime: Awaited<ReturnType<typeof createRuntime>>, use: Partial<Use>) =>
    runtime.call<{ charged: boolean }>("usage.charged", { type: "llm", subject: "m/a", ...use })
      .then((said) => said.charged);
  // An app with no rules to read.
  const plain = await createRuntime({ store: memoryStore(), features: [usage, app] });
  try {
    assertEquals(await charged(plain, {}), true, "no price is its cost");
    assertEquals(await charged(plain, { subject: "m/free" }), false);
    assertEquals(await charged(plain, { subject: "m/some" }), true);
    await assertRejects(() =>
      plain.call("usage.charged", { type: "llm", subject: "m/a" }, {
        actor: { kind: "person", id: "ana" },
      })
    );
  } finally {
    await plain.close();
  }
  const rules = defineFeature({
    name: "rules",
    collections: { priceRule: defineCollection({ schema: { type: "object" } }) },
    actions: {
      "test.rule": defineAction({
        input: { type: "object" },
        // As an install writes one: a grant of the system's.
        run: async (ctx, rule) =>
          void await ctx.as(grant("plugins")).db.collection("priceRule").insertOne(rule),
      }),
    },
  });
  const runtime = await createRuntime({ store: memoryStore(), features: [usage, app, rules] });
  try {
    const by = (agent: string) => ({ "tags.agent": { $in: [agent] } });
    for (
      const rule of [
        // Installed second, so its word on `both` comes second.
        { _id: "b/ai", installedAt: "2026-10-02", order: 0, use: by("both"), price: 1 },
        { _id: "a/ai", installedAt: "2026-10-01", order: 1, use: by("reader"), price: 0 },
        { _id: "a/both", installedAt: "2026-10-01", order: 2, use: by("both"), price: 0 },
        {
          _id: "a/part",
          installedAt: "2026-10-01",
          order: 0,
          use: { ...by("reader"), type: "image" },
          price: { $multiply: ["$price", 0.5] },
        },
        { _id: "a/cost", installedAt: "2026-10-01", order: 3, use: by("costed"), cost: 1 },
        // One on an event says nothing of a use.
        { _id: "a/done", installedAt: "2026-10-01", order: 4, on: "job.used", price: 5 },
      ]
    ) await runtime.call("test.rule", { plugin: "p", install: rule._id.split("/")[0], ...rule });
    const as = (agent: string) => ({ tags: { agent } });
    assertEquals(await charged(runtime, as("reader")), false);
    assertEquals(await charged(runtime, { ...as("reader"), type: "image" }), true, "a formula");
    assertEquals(await charged(runtime, as("both")), false, "the first installed");
    assertEquals(await charged(runtime, as("costed")), true, "no price of its own");
    assertEquals(await charged(runtime, as("other")), true);
    assertEquals(await charged(runtime, {}), true);
  } finally {
    await runtime.close();
  }
});
