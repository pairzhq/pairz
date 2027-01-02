/**
 * Reshapes (`Feature.reshapes`): documents an older release stored become
 * what this one reads as the owner starts, before its upgrades, a page at a
 * time, once per store, with nothing on the record; `unshape` puts them back.
 */
import { assert, assertEquals } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
  defineProcessor,
  type Doc,
  type Filter,
  type Store,
} from "../mod.ts";
import { type Reshape, unshape } from "../reshape.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";

const text = { type: "string" } as const;
const before = defineFeature({
  name: "notes",
  collections: {
    note: {
      schema: { type: "object", properties: { in: text, n: { type: "number" } } },
    },
    pad: { schema: { type: "object", properties: { name: text } } },
  },
  actions: {
    "note.read": defineAction({
      input: { type: "object" },
      run: async (ctx, input: { from: string; filter: Filter }) =>
        await ctx.as().db.collection(input.from).find(input.filter),
    }),
    "note.add": defineAction({
      input: { type: "object" },
      run: async (ctx, input: { notes: Doc[]; pads?: Doc[] }) => {
        await ctx.as().db.collection("note").insertMany(input.notes);
        if (input.pads) await ctx.as().db.collection("pad").insertMany(input.pads);
      },
    }),
  },
});

const reshapes: Record<string, Reshape> = {
  "note.seen": {
    collection: "note",
    doc: (doc) => typeof doc.in === "string" ? { ...doc, in: [doc.in] } : undefined,
    back: (doc) => Array.isArray(doc.in) ? { ...doc, in: doc.in[0] } : undefined,
  },
  "pad.name": { collection: "pad", to: "book", doc: () => undefined, back: () => undefined },
};

/** What each upgrade found, and what Processors heard. */
let found: unknown[] = [];
const after = defineFeature({
  name: "notes",
  collections: {
    note: {
      schema: {
        type: "object",
        properties: { in: { type: "array", items: text }, n: { type: "number" } },
      },
    },
    book: { schema: { type: "object", properties: { name: text } } },
  },
  actions: {
    "note.read": before.actions!["note.read"],
    "note.upgrade": defineAction({
      run: async (ctx) =>
        void found.push((await ctx.as().db.collection("note").findOne({ _id: "n1" }))?.in),
    }),
  },
  processors: {
    "note.heard": defineProcessor({
      on: ["note.updated", "book.created", "pad.deleted"],
      run: (_ctx, event) => void found.push(event.type),
    }),
  },
  upgrades: ["note.upgrade"],
  reshapes,
});

/** Each SQL store, on what one test made of it. */
const stores: [string, () => Promise<() => Promise<Store>>][] = [
  ["SQLite", async () => {
    const path = await tempFile();
    return async () => await sqliteStore({ path });
  }],
  ["PostgreSQL", async () => {
    const pool = await postgresPool({ url: ":memory:" });
    return async () => await postgresStore({ pool, schema: "app" });
  }],
];

for (const [name, make] of stores) {
  test(`reshapes: what was stored before is read as it is now, once, and put back (${name})`, async () => {
    const open = await make();
    found = [];
    const notes = Array.from({ length: 2_500 }, (_, i) => ({ _id: `n${i}`, in: "alpha", n: i }));
    let runtime = await createRuntime({ store: await open(), features: [before] });
    await runtime.call("note.add", { notes, pads: [{ _id: "p1", name: "Plans" }] });
    await runtime.close();

    let told = 0;
    const upgrading = () => void told++;
    runtime = await createRuntime({ store: await open(), features: [after], upgrading });
    await runtime.idle();
    assert(told > 0, "whoever opens it hears that it takes longer");
    const read = (collection: string, filter: Filter = {}) =>
      runtime.call<Doc[]>("note.read", { from: collection, filter });
    assertEquals((await read("note", { in: "alpha" })).length, 2_500);
    assertEquals((await read("note", { _id: "n2400" }))[0], {
      _id: "n2400",
      in: ["alpha"],
      n: 2400,
    });
    assertEquals(await read("book"), [{ _id: "p1", name: "Plans" }]);
    // The upgrade read the new shape; no Processor heard of any of it.
    assertEquals(found, [["alpha"]]);
    await runtime.close();

    // Stopped halfway: it goes on from where it was, and what's made already stays.
    const store = await open();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.replace("sys.upgrades", { _id: "note.seen" }, { after: "n5" }, { upsert: true });
      await tx.update("note", { _id: "n9" }, { $set: { in: "beta" } });
    });
    await store.close();
    runtime = await createRuntime({ store: await open(), features: [after] });
    assertEquals((await read("note", { _id: "n9" }))[0].in, ["beta"]);
    await runtime.close();

    // Back, for the release before.
    const again = await open();
    const claimed = await again.open();
    assertEquals(await unshape(again, claimed.epoch, reshapes), {
      "pad.name": 1,
      "note.seen": 2_500,
    });
    await again.close();
    runtime = await createRuntime({ store: await open(), features: [before] });
    assertEquals((await read("note", { in: "alpha" })).length, 2_499);
    assertEquals(await read("pad"), [{ _id: "p1", name: "Plans" }]);
    await runtime.close();
  });
}

test("reshapes: a new store has nothing of before, and says so", async () => {
  const store = memoryStore();
  const runtime = await createRuntime({ store, features: [after] });
  assertEquals(
    (await store.find("sys.upgrades", { _id: { $in: Object.keys(reshapes) } })).length,
    2,
  );
  await runtime.close();
});
