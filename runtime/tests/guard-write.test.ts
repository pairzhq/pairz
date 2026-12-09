/**
 * A guard is told which write it's asked about (an insert, an update, a
 * replacement or a delete), so a rule can let people add and change a
 * collection's documents but not delete them, from outside and in code; and,
 * for an update or a replace, the fields it changes, so a field can change
 * only through an Action while people edit the rest with plain saves.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  byCollection,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  failure,
  type ViewContext,
} from "../mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { test, TEST_ACTOR, testWho } from "../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const told: string[] = [];

const notes = defineFeature({
  name: "notes",
  collections: {
    note: defineCollection({
      schema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
        additionalProperties: false,
      },
    }),
  },
  // People add and change notes; only the app deletes them.
  guard: (actor, { collection, write }) => {
    if (collection !== "note" || actor.kind !== "person") return undefined;
    if (write) told.push(write);
    if (write === "delete") throw failure("forbidden", "Notes aren't deleted.", { public: true });
    return true;
  },
  actions: {
    "note.drop": defineAction({
      input: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      allow: () => true,
      run: (ctx, { id }) => ctx.db.collection("note").deleteOne({ _id: id }),
    }),
  },
});

test("a guard knows an insert from an update, a replacement and a delete", async () => {
  const rt = await createRuntime({ store: memoryStore(), features: [notes, testWho] });
  const as = (method: string, path: string, body?: unknown) =>
    rt.fetch(
      new Request(`http://localhost/api/collections/note${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
        headers: { "content-type": "application/json", [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
  try {
    const made = await as("POST", "", { _id: "n1", text: "a" });
    assertEquals(made.status, 201);
    assertEquals((await as("PATCH", "/n1", { text: "b" })).status, 200);
    assertEquals((await as("PUT", "/n1", { text: "c" })).status, 200);
    const gone = await as("DELETE", "/n1");
    assertEquals(gone.status, 403);
    assertEquals((await gone.json()).error.message, "Notes aren't deleted.");
    // In code, for her, the same.
    await assertRejects(() => rt.call("note.drop", { id: "n1" }, { actor: ana }), Error, "deleted");
    for (const write of ["insert", "update", "replace", "delete"]) {
      assertEquals(told.includes(write), true, write);
    }
  } finally {
    await rt.close();
  }
});

test("byCollection: each collection's rule, and none for any other", async () => {
  const guard = byCollection({
    note: (_actor, { write }) => (write === "delete" ? { never: true } : true),
    tag: () => ({ mine: true }),
  });
  const ctx = {} as Parameters<typeof guard>[2];
  assertEquals(
    await guard(ana, { collection: "note", access: "write", write: "insert" }, ctx),
    true,
  );
  assertEquals(await guard(ana, { collection: "note", access: "write", write: "delete" }, ctx), {
    never: true,
  });
  assertEquals(await guard(ana, { collection: "tag", access: "read" }, ctx), { mine: true });
  assertEquals(await guard(ana, { collection: "other", access: "read" }, ctx), undefined);
  // Not one of Object's own names either.
  assertEquals(await guard(ana, { collection: "toString", access: "read" }, ctx), undefined);
});

type Card = { title: string; column: string; note?: { text: string } };
type CardView = { save(update: Record<string, unknown>): Promise<unknown> };
const inCode: (string[] | undefined)[] = [];

const board = defineFeature({
  name: "board",
  collections: {
    card: defineCollection({
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          column: { type: "string" },
          note: {
            type: "object",
            properties: { text: { type: "string" } },
            additionalProperties: false,
          },
        },
        required: ["title", "column"],
        additionalProperties: false,
      },
    }),
  },
  // A card moves only through card.move; people edit the rest with plain saves.
  guard: byCollection({
    card: (_actor, { write, changed, direct }) => {
      if (direct && changed?.includes("column")) {
        throw failure("forbidden", "Move a card with card.move.", { public: true });
      }
      if (!direct && write === "update") inCode.push(changed);
      return true;
    },
  }),
  actions: {
    "card.move": defineAction({
      input: {
        type: "object",
        properties: { card: { type: "string" }, column: { type: "string" } },
        required: ["card", "column"],
      },
      allow: () => true,
      run: (ctx, { card, column }) =>
        ctx.db.collection("card").updateOne({ _id: card }, { $set: { column } }),
    }),
  },
  views: {
    card: (_: unknown, ctx: ViewContext): CardView => ({
      save: (update) => ctx.db.collection<Card>("card").updateOne({ _id: "c1" }, update),
    }),
  },
});

test("a field only an Action changes: a direct write of it is refused, of the rest allowed", async () => {
  const store = memoryStore();
  const rt = await createRuntime({ store, features: [board, testWho] });
  const as = (method: string, path: string, body?: unknown) =>
    rt.fetch(
      new Request(`http://localhost/api/collections/card${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
        headers: { "content-type": "application/json", [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
  try {
    assertEquals((await as("POST", "", { _id: "c1", title: "Ship", column: "todo" })).status, 201);
    // REST (a script's too): the title and a nested field save; the column doesn't, however sent.
    assertEquals((await as("PATCH", "/c1", { title: "Ship it" })).status, 200);
    assertEquals((await as("PATCH", "/c1", { $set: { "note.text": "Friday" } })).status, 200);
    for (
      const update of [{ $set: { column: "done" } }, { column: "done" }, { $unset: { column: "" } }]
    ) {
      const refused = await as("PATCH", "/c1", update);
      assertEquals(refused.status, 403, JSON.stringify(update));
      assertEquals((await refused.json()).error.message, "Move a card with card.move.");
    }
    // A replace changes every field, its column too.
    assertEquals((await as("PUT", "/c1", { title: "Ship", column: "todo" })).status, 403);
    // A View's handler: the same plain save, under the same rule.
    const view = rt.observe<CardView>("card", {}, { actor: ana });
    const ready = await view.ready;
    assert(ready.status === "ready");
    await ready.value.save({ title: "Ship today" });
    await assertRejects(() => ready.value.save({ $set: { column: "done" } }), Error, "card.move");
    view.close();
    // The Action moves it.
    await rt.call("card.move", { card: "c1", column: "done" }, { actor: ana });
    assertEquals(await store.find("card"), [{
      _id: "c1",
      title: "Ship today",
      column: "done",
      note: { text: "Friday" },
    }]);
    // In code too, the rule is told what an update changes.
    assertEquals(inCode.at(-1), ["column"]);
  } finally {
    await rt.close();
  }
});
