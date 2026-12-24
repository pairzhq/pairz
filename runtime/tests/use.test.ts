/**
 * What work used (`ctx.use`) goes on the event of that work: the nearest
 * recorded Action's end, completed or failed, however deep the call that
 * said it, and in or out of a transaction; or, with none around, one
 * `job.used` event a job. It's tagged with who acted and where, costs no
 * call of its own to the owner, reads as a collection nothing writes, is
 * heard by who asks for it, and never goes outside. On memory, SQLite and
 * PostgreSQL.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createExecutor,
  createOwner,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  type Event,
  people,
  type Runtime,
  type Store,
  type UsageEntry,
} from "../mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../stores/sql/postgres/mod.ts";
import { env, tempFile, test } from "../../testing/mod.ts";

type Row = UsageEntry & { _id: string; event: string };

const any = { type: "object", properties: {} } as const;
const ana: Actor = { kind: "person", id: "ana", in: "shop", thread: "t1" };
const bot: Actor = { kind: "agent", id: "bot", in: "shop", thread: "t1", for: { ...ana } };

/** Each event with usage a Processor heard, by its id. */
let heard: string[] = [];
let everything: string[] = [];

const said = (type: string, price?: number) => ({
  type,
  subject: `${type}/x`,
  quantities: { calls: 1 },
  ...(price !== undefined ? { price, cost: price / 2 } : {}),
});

const work = defineFeature({
  name: "work",
  collections: {
    usage: {
      from: "usage",
      schema: { type: "object", properties: { type: { type: "string" } } },
      queries: {
        all: (used) => used.find({}, { sort: { at: 1 } }),
        // A search from a screen: it uses, and nothing around it is recorded.
        searched: {
          allow: people,
          run: async (_used, _params, ctx) => {
            await ctx.call("embed", {});
            ctx.use(said("search"));
            return "found";
          },
        },
      },
    },
    note: defineCollection({
      schema: { type: "object", properties: { text: { type: "string" } } },
    }),
  },
  // Notes are everyone's, and so, says a careless rule, is what was used.
  guard: () => ({}),
  actions: {
    // Unrecorded: what it uses is its caller's.
    embed: defineAction({
      record: false,
      allow: people,
      run: (ctx) => void ctx.use(said("embeddings", 1)),
    }),
    step: defineAction({
      input: { type: "object", properties: { fail: { type: "boolean" } } },
      allow: people,
      run: async (ctx, { fail }) => {
        ctx.use(said("llm", 2));
        await ctx.call("embed", {});
        if (fail) throw new Error("no");
      },
    }),
    // A recorded call in another: each its own.
    turn: defineAction({
      allow: people,
      run: async (ctx) => {
        ctx.use(said("search", 4));
        await ctx.call("step", {});
        await ctx.call("step", { fail: true }).catch(() => {});
      },
    }),
    // Atomic: in whoever's transaction it's called into.
    sold: defineAction({
      atomic: true,
      allow: people,
      input: { type: "object", properties: { fail: { type: "boolean" } } },
      run: async (ctx, { fail }) => {
        ctx.use(said("tax", 8));
        await ctx.db.collection("note").insertOne({ text: "sold" });
        if (fail) throw new Error("no tax");
      },
    }),
    // It calls one in a transaction of its own, and gives up after, or not.
    sell: defineAction({
      allow: people,
      input: {
        type: "object",
        properties: { late: { type: "boolean" }, fail: { type: "boolean" } },
      },
      run: async (ctx, { late, fail }) => {
        ctx.use(said("search", 4));
        await ctx.transaction(async (tx) => {
          await tx.call("sold", { fail: false });
          ctx.use(said("map", 16));
          if (late) throw new Error("changed its mind");
          if (fail) await tx.call("sold", { fail });
        });
      },
    }),
    // All of it one transaction.
    whole: defineAction({
      transaction: true,
      allow: people,
      input: { type: "object", properties: { fail: { type: "boolean" } } },
      run: async (ctx, { fail }) => {
        ctx.use(said("search", 4));
        await ctx.call("sold", { fail: false });
        if (fail) throw new Error("changed its mind");
      },
    }),
    write: defineAction({
      allow: people,
      input: { type: "object", properties: { text: { type: "string" } } },
      run: (ctx, { text }) => ctx.db.collection("note").insertOne({ text }),
    }),
    bad: defineAction({
      input: any,
      run: (ctx, input) => ctx.use(input as never),
    }),
    // Once, then left running: what it says after is its caller's.
    left: defineAction({
      record: false,
      run: async (ctx) => {
        await ctx.call("walks-away", {});
        await new Promise((resolve) => setTimeout(resolve, 20));
      },
    }),
    "walks-away": defineAction({
      run: (ctx) => void setTimeout(() => ctx.use(said("late")), 5),
    }),
    forge: defineAction({
      input: { type: "object", properties: { collection: { type: "string" } } },
      run: (ctx, { collection }) =>
        ctx.db.collection(collection!).insertOne({ _id: "x", type: "llm", price: -5 }),
    }),
    give: defineAction({
      input: any,
      run: (ctx) =>
        ctx.emit("gave", { why: "late" }, { id: "gave:1", usage: [{ ...said("llm"), price: -2 }] }),
    }),
  },
  events: { gave: { schema: { type: "object", properties: { why: { type: "string" } } } } },
  processors: {
    // Outside any recorded Action: two uses, one write, one event.
    summarize: {
      on: "note.created",
      where: { "doc.text": "sum" },
      run: async (ctx, event) => {
        await ctx.call("embed", {});
        ctx.use({ ...said("llm", 2), tags: { agent: "summarizer" } });
        await ctx.db.collection("note").updateOne(
          { _id: (event.data as { _id: string })._id },
          { $set: { text: "summed" } },
        );
      },
    },
    used: {
      on: "*",
      where: { usage: { $exists: true } },
      run: (_ctx, event) => void heard.push(event.id),
    },
    all: { on: "*", run: (_ctx, event) => void everything.push(event.type) },
  },
  views: {
    used: (_item, ctx) => {
      const read = ctx.db.collection<Row>("usage").find({ type: "llm" });
      return read.status === "ready" ? read.value.length : undefined;
    },
  },
});

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const STORES: Record<string, () => Promise<Store> | Store> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile() }),
  ...(POSTGRES
    ? {
      postgres: () =>
        postgresStore({ url: POSTGRES, schema: `use_${crypto.randomUUID().slice(0, 8)}` }),
    }
    : {}),
};

const each = (name: string, fn: (runtime: Runtime, store: Store) => Promise<void>) => {
  for (const [kind, open] of Object.entries(STORES)) {
    test(`${name} (${kind})`, async () => {
      heard = [];
      everything = [];
      const store = await open();
      const runtime = await createRuntime({ store, features: [work] });
      try {
        await fn(runtime, store);
      } finally {
        await runtime.close();
      }
    });
  }
};

const uses = async (store: Store) =>
  (await store.events(0, 10_000)).filter((event) => event.usage?.length);
/** What an event used, by name: entries go by time, and two may share a millisecond, or not. */
const types = (event: Event | undefined) => event?.usage?.map((entry) => entry.type).sort() ?? [];
const rows = (runtime: Runtime) => runtime.query<Row[]>("usage.all");
const paid = async (runtime: Runtime) =>
  (await rows(runtime)).reduce((sum, row) => sum + (row.price ?? 0), 0);

each("an Action's uses are on its end, whoever said them, and a failed one keeps its own", async (
  runtime,
  store,
) => {
  await runtime.call("turn", {}, { actor: bot });
  await runtime.idle();
  const found = await uses(store);
  assertEquals(found.map((e) => [e.type, e.data.action, types(e)]), [
    ["action.completed", "step", ["embeddings", "llm"]],
    ["action.failed", "step", ["embeddings", "llm"]],
    ["action.completed", "turn", ["search"]],
  ]);
  for (const event of found) {
    assertEquals(event.id, `${event.cause}:end:1`, "named by the call and the attempt");
    for (const entry of event.usage!) {
      assertEquals(entry.tags, { agent: "bot", person: "ana", space: "shop", thread: "t1" });
      assert(entry.at <= event.at);
    }
    assert(!JSON.stringify(event.data).includes("price"), "never in its data");
  }
  // Read as a collection, each a document.
  const read = await rows(runtime);
  assertEquals(read.length, 5);
  assertEquals(
    read.map((row) => row._id).sort(),
    found.flatMap((e) => e.usage!.map((_, i) => `${e.id}#${i}`)).sort(),
  );
  assertEquals(await paid(runtime), 10);
});

each("a transaction that rolls back takes nothing used with it", async (runtime, store) => {
  // It committed: what the atomic Action used is on that Action's event.
  await runtime.call("sell", {}, { actor: ana });
  assertEquals((await uses(store)).map((e) => [e.data.action, types(e)]), [
    ["sold", ["tax"]],
    ["sell", ["map", "search"]],
  ]);
  assertEquals(await paid(runtime), 28);
  // Rolled back after it: used all the same, by whoever called it.
  await runtime.call("sell", { late: true }, { actor: ana }).catch(() => {});
  assertEquals((await uses(store)).slice(2).map((e) => [e.type, e.data.action, types(e)]), [
    ["action.failed", "sell", ["map", "search", "tax"]],
  ]);
  assertEquals(await paid(runtime), 56);
  // A second one fails in it: its failure keeps what both used, once.
  await runtime.call("sell", { fail: true }, { actor: ana }).catch(() => {});
  assertEquals((await uses(store)).slice(3).map((e) => [e.type, e.data.action, types(e)]), [
    ["action.failed", "sold", ["tax", "tax"]],
    ["action.failed", "sell", ["map", "search"]],
  ]);
  assertEquals(await paid(runtime), 92);
});

each("an Action that is a transaction keeps what it used when it fails", async (runtime, store) => {
  await runtime.call("whole", {}, { actor: ana });
  await runtime.call("whole", { fail: true }, { actor: ana }).catch(() => {});
  assertEquals((await uses(store)).map((e) => [e.type, e.data.action, types(e)]), [
    ["action.completed", "sold", ["tax"]],
    ["action.completed", "whole", ["search"]],
    ["action.failed", "whole", ["search", "tax"]],
  ]);
  assertEquals(await paid(runtime), 24);
});

each("outside any recorded Action, a job's uses are one job.used, with its next write", async (
  runtime,
  store,
) => {
  const before = runtime.stats().calls;
  await runtime.call("write", { text: "sum" }, { actor: bot });
  await runtime.idle();
  const [event, ...more] = await uses(store);
  assertEquals(more, []);
  assertEquals([event.type, event.data, types(event)], [
    "job.used",
    { processor: "summarize" },
    ["embeddings", "llm"],
  ]);
  const events = await store.events(0, 100);
  assertEquals(event.cause, events.find((e) => e.type === "note.created")!.id);
  assertEquals(events.find((e) => e.seq === event.seq + 1)!.type, "note.updated", "one commit");
  // A tag the code gave stays; the rest are who acted's.
  assertEquals(event.usage!.map((entry) => entry.tags!.agent), ["bot", "summarizer"]);
  assertEquals(event.usage![1].tags!.person, "ana");
  // The Action's own write and end, and the Processor's one write: saying it was used cost no call.
  assertEquals(runtime.stats().calls - before, 3);
});

each("a query's uses are kept too, as its job ends; what's called says whose", async (
  runtime,
  store,
) => {
  assertEquals(await runtime.query("usage.searched", {}, { actor: ana }), "found");
  assertEquals((await uses(store)).map((e) => [e.type, e.data, types(e), e.actor?.id]), [
    ["job.used", { query: "usage.searched" }, ["embeddings", "search"], "ana"],
  ]);
  await runtime.call("embed", {}, { actor: ana });
  assertEquals((await uses(store))[1].data, { action: "embed" });
  assertEquals((await rows(runtime)).map((row) => row.tags?.person), ["ana", "ana", "ana"]);
  // Said by code an Action left running, once its end is saved: the job's own.
  await runtime.call("left", {});
  assertEquals((await uses(store)).slice(2).map((e) => [e.data, types(e)]), [
    [{ action: "left" }, ["late"]],
  ]);
});

each("a Processor hears each event with usage once, and one that hears all, all", async (
  runtime,
  store,
) => {
  await runtime.call("turn", {}, { actor: bot });
  await runtime.call("write", { text: "sum" }, { actor: bot });
  await runtime.call("write", { text: "plain" }, { actor: bot });
  await runtime.idle();
  assertEquals(heard.toSorted(), (await uses(store)).map((e) => e.id).toSorted());
  assertEquals(heard.length, 4);
  assertEquals(everything.length, (await store.events(0, 1_000)).length);
});

each("an event a feature emits may carry it, once however often it's sent", async (
  runtime,
  store,
) => {
  await runtime.call("give", {});
  await runtime.call("give", {});
  assertEquals((await uses(store)).map((e) => [e.id, e.data, e.usage![0].price]), [
    ["gave:1", { why: "late" }, -2],
  ]);
  assertEquals(await paid(runtime), -2);
});

each("what a watched View reads of it follows each new use", async (runtime) => {
  const seen = runtime.observe<number>("used", {}, {});
  try {
    assertEquals((await seen.ready).status, "ready");
    await runtime.call("step", {}, { actor: ana });
    await runtime.idle();
    assertEquals((seen.get() as { value?: number }).value, 1);
    // The cache it's read through follows too.
    assertEquals((await rows(runtime)).length, 2);
    await runtime.call("step", {}, { actor: ana });
    assertEquals((await rows(runtime)).length, 4);
  } finally {
    seen.close();
  }
});

test("nothing writes it: say what was used instead; and a bad use fails where it's said", async () => {
  const runtime = await createRuntime({ store: memoryStore(), features: [work] });
  try {
    await assertRejects(
      () => runtime.call("forge", { collection: "usage" }),
      Error,
      "say what was used with ctx.use",
    );
    await assertRejects(
      () => runtime.call("forge", { collection: "sys.usage" }),
      Error,
      "is read through a collection",
    );
    for (
      const [use, why] of [
        [{ subject: "x", quantities: {} }, "type is a name"],
        [{ type: "llm", subject: "", quantities: {} }, "subject is a name"],
        [{ type: "llm", subject: "x" }, "quantities are numbers"],
        [{ type: "llm", subject: "x", quantities: { input: "12" } }, "quantities are numbers"],
        [{ type: "llm", subject: "x", quantities: {}, price: "7" }, "price is a number"],
        [{ type: "llm", subject: "x", quantities: {}, tags: { agent: 7 } }, "tags are strings"],
        [{ type: "llm", subject: "x", quantities: {}, at: "yesterday" }, "at is a time"],
        [{ type: "llm", subject: "x", quantities: {}, at: 7 }, "at is a time"],
      ] as const
    ) await assertRejects(() => runtime.call("bad", use), Error, why);
    assertEquals(await rows(runtime), []);
    // Said by another clock, it's kept by UTC's, whose days it's counted in.
    await runtime.call("bad", {
      type: "llm",
      subject: "x",
      quantities: {},
      at: "2026-10-01T22:30:00-03:00",
    });
    assertEquals((await rows(runtime)).map((row) => row.at), ["2026-10-02T01:30:00.000Z"]);
  } finally {
    await runtime.close();
  }
});

test("a collection read from usage takes nothing a stored one has, and its events are the runtime's", async () => {
  const schema = { type: "object", properties: { type: { type: "string" } } } as const;
  const starts = (feature: Parameters<typeof defineFeature>[0]) => () =>
    createRuntime({ store: memoryStore(), features: [work, defineFeature(feature)] });
  await assertRejects(
    starts({ name: "more", collections: { usage: { indexes: [["type"]] } } }),
    Error,
    "it takes no indexes",
  );
  await assertRejects(
    starts({ name: "more", collections: { mine: { from: "usage", schema, records: true } } }),
    Error,
    "it takes no `records`",
  );
  for (const type of ["job.used", "usage.moved"]) {
    await assertRejects(
      starts({ name: "more", events: { [type]: { schema } } }),
      Error,
      "the runtime's own",
    );
  }
});

test("it never goes outside: not on the events feed, nor by a direct read, whatever a rule says", async () => {
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [
      work,
      defineFeature({ name: "in", who: () => ana }),
    ],
  });
  try {
    const get = (path: string, init: RequestInit = {}) =>
      runtime.fetch(new Request(`http://localhost${path}`, init));
    const feed = await get("/api/events", { headers: { accept: "text/event-stream" } });
    assertEquals(feed.status, 200);
    const reader = feed.body!.pipeThrough(new TextDecoderStream()).getReader();
    const done = await get("/api/actions/step", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: "{}",
    });
    assertEquals(done.status, 200, await done.clone().text());
    await runtime.call("write", { text: "sum" }, { actor: ana });
    await runtime.idle();
    let text = "";
    while (!text.includes("note.updated")) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
    }
    await reader.cancel();
    assert(text.includes("note.created") && text.includes("action.completed"), text);
    for (const hidden of ["usage", "price", "cost", "job.used"]) {
      assert(!text.includes(hidden), `${hidden} in ${text}`);
    }
    const read = await get("/api/collections/usage");
    assert(!(await read.text()).includes("price"));
    assert(read.status >= 400, String(read.status));
    await assertRejects(
      () => runtime.bytes("usage", { type: "llm" }, "subject", { actor: ana }),
      Error,
      "nobody outside reads it directly",
    );
  } finally {
    await runtime.close();
  }
});

test("a finish whose answer was lost, sent again, adds nothing", async () => {
  // The owner commits the Action's end, and its executor never hears: it says the call failed.
  const store = memoryStore();
  let lose = true;
  const owner = await createOwner({
    store,
    features: [work],
    transports: [{ type: "in-process", config: { topic: "use.lost" } }],
  });
  const real = store.transaction.bind(store);
  store.transaction = async (epoch, run, options) => {
    const done = await real(epoch, run, options);
    if (lose && done.events.some((e) => e.type === "action.completed")) {
      lose = false;
      throw new Error("the network");
    }
    return done;
  };
  const executor = createExecutor({
    features: [work],
    transport: { type: "in-process", config: { topic: "use.lost" } },
  });
  try {
    await assertRejects(() => owner.call("step", {}, { actor: ana, id: "c1" }), Error, "network");
    const ends = (await store.events(0, 100)).filter((e) => e.usage);
    assertEquals(ends.map((e) => [e.id, e.type]), [["c1:end:1", "action.completed"]]);
  } finally {
    await owner.close();
    await executor.stop();
  }
});

test("stopped work writes nothing more, and says how it ended with what it had used", async () => {
  const store = memoryStore();
  let begun = Promise.withResolvers<void>();
  const late: string[] = [];
  const runtime = await createRuntime({
    store,
    features: [defineFeature({
      name: "slow",
      collections: { note: defineCollection({ schema: any }) },
      actions: {
        // It hears that it's stopped, uses up what it had begun, and tries to go on.
        hears: defineAction({
          run: async (ctx) => {
            ctx.use(said("search", 1));
            await ctx.call("inner", {});
          },
        }),
        inner: defineAction({
          run: async (ctx) => {
            ctx.use(said("llm", 2));
            begun.resolve();
            await new Promise((done) => ctx.signal.addEventListener("abort", done, { once: true }));
            ctx.use(said("tokens", 3));
            await ctx.call("costly", {}).catch((error) => late.push(error.code));
            await ctx.db.collection("note").insertOne({ text: "after" }).catch((error) => {
              late.push(error.code);
              throw new Error("something else");
            });
          },
        }),
        costly: defineAction({ run: () => void late.push("it began") }),
        // It never hears.
        deaf: defineAction({
          run: async (ctx) => {
            ctx.use(said("llm", 2));
            begun.resolve();
            await new Promise(() => {});
          },
        }),
      },
    })],
  });
  const stopped = async (action: string) => {
    begun = Promise.withResolvers<void>();
    const call = runtime.call(action, {}, { id: action });
    const failed = assertRejects(() => call, Error, "Cancelled");
    await begun.promise;
    const at = performance.now();
    assertEquals(await runtime.cancel({ call: action }), true);
    await failed;
    return performance.now() - at;
  };
  const ends = async (action: string) =>
    (await store.events(0, 1_000)).filter((e) =>
      e.type === "action.failed" && e.data.action === action
    ).map((e) => [(e.data.error as { code?: string }).code, types(e)]);
  try {
    assert(await stopped("hears") < 500, "one that hears ends at once");
    assertEquals(late, ["cancelled", "cancelled"], "no Action begins, and nothing's written");
    assertEquals(await ends("hears"), [["cancelled", ["search"]]]);
    assertEquals(await ends("inner"), [["cancelled", ["llm", "tokens"]]]);
    assertEquals(await store.count("note"), 0);
    // One that doesn't is cut off, and its end is the owner's to write: what it used isn't known.
    assert(await stopped("deaf") < 3_000);
    assertEquals(await ends("deaf"), [["cancelled", []]]);
  } finally {
    await runtime.close();
  }
});
