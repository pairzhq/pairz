/**
 * An index on a field that holds a list, declared as any other
 * (`indexes: [["spaces", "at"]]`): what its schema must say, and that reads
 * through it follow what Actions write.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { type Context, createRuntime, defineFeature, type IndexDef, type Store } from "../mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";

type Note = { _id: string; spaces: string[]; at: string };

/** Notes, each with the spaces that see it. */
const notes = (indexes: IndexDef[], run = async (_db: Context["db"]) => {}) =>
  defineFeature({
    name: "notes",
    collections: {
      note: {
        schema: {
          type: "object",
          properties: {
            spaces: { type: "array", items: { type: "string" } },
            tags: { type: ["array", "null"], items: { type: "string" } },
            pairs: { type: "array", items: { type: "array", items: { type: "string" } } },
            at: { type: "string" },
          },
          required: ["spaces", "at"],
          additionalProperties: false,
        },
        indexes,
      },
    },
    actions: { "note.try": { run: (ctx) => run(ctx.db) } },
  });

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

for (const [name, store] of Object.entries(stores)) {
  test(`${name}: a collection is read by the values of a list its index holds`, async () => {
    const tried = notes(
      [
        ["spaces", "at"],
        ["spaces.1"],
        { fields: ["at"], where: { "spaces.1": { $exists: true } } },
      ],
      async (db) => {
        const note = db.collection<Note>("note");
        await note.insertMany([
          { _id: "a", spaces: ["alpha"], at: "1" },
          { _id: "b", spaces: ["alpha", "beta"], at: "2" },
          { _id: "all", spaces: ["*"], at: "3" },
          { _id: "most", spaces: ["*", "-", "-alpha"], at: "4" },
        ]);
        const ids = (docs: { _id: string }[]) => docs.map((doc) => doc._id);
        const seen = async (spaces: unknown) =>
          ids(await note.find({ spaces }).sort({ at: -1 }).limit(10).toArray());
        assertEquals(await seen({ $in: ["alpha", "*"], $ne: "-alpha" }), ["all", "b", "a"]);
        await note.updateOne({ _id: "a" }, { $addToSet: { spaces: "beta" } });
        await note.updateOne({ _id: "b" }, { $pull: { spaces: "beta" } });
        assertEquals(await seen("beta"), ["a"]);
        // By place: those with two or more, and what's second.
        const several = note.find({ "spaces.1": { $exists: true } }).sort({ at: 1 });
        assertEquals(ids(await several.toArray()), ["a", "most"]);
        assertEquals((await note.findOne({ "spaces.1": "beta" }))?._id, "a");
      },
    );
    const runtime = await createRuntime({ features: [tried], store: await store() });
    await runtime.call("note.try", {});
    await runtime.close();
  });
}

test("an index holds scalars, and one list of them at most", async () => {
  const refused = async (...fields: string[]) =>
    (await assertRejects(
      () => createRuntime({ features: [notes([fields])], store: memoryStore() }),
      Error,
    )).message;
  assertEquals(
    await refused("tags", "spaces"),
    `Collection "note" indexes "tags" and "spaces" together, which both hold a list: an index has ` +
      `one at most`,
  );
  assertEquals(
    await refused("pairs"),
    `Collection "note" indexes "pairs", which its schema doesn't type as a string, number or ` +
      `boolean, or a list of them`,
  );
});
