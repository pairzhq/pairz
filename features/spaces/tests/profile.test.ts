/** A person's profile, kept by several things at once as they arrive: none of them fails. */
import { assertEquals } from "@std/assert";
import type { Context } from "../../../runtime/mod.ts";
import { test } from "../../../testing/mod.ts";
import { keepProfile } from "../lib/profile.ts";

test("a profile another writer made just now is kept all the same", async () => {
  const docs = new Map<string, Record<string, unknown>>();
  const profiles = {
    findOne: () => Promise.resolve(null),
    updateOne: (
      { _id }: { _id: string },
      { $set }: { $set: Record<string, unknown> },
      { upsert }: { upsert: boolean },
    ) => {
      // As a store says it, when one came in between the look and the write.
      if (upsert && docs.has(_id)) {
        return Promise.reject(Object.assign(new Error("Duplicate"), { code: "duplicate_key" }));
      }
      docs.set(_id, $set);
      return Promise.resolve({});
    },
  };
  const ctx = { as: () => ({ db: { collection: () => profiles } }) } as unknown as Context;
  await keepProfile(ctx, { _id: "ana", name: "Ana" });
  await keepProfile(ctx, { _id: "ana", name: "Ana B." });
  assertEquals(docs.get("ana")?.name, "Ana B.");
});
