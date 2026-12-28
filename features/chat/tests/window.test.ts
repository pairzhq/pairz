/** What an agent is sent of its thread, while others write there (lib/lineage.ts). */
import { assertEquals } from "@std/assert";
import type { Message } from "../mod.ts";
import { lineage } from "../lib/lineage.ts";
import { test } from "../../../testing/mod.ts";

test("a message that comes as an agent's thread is read never takes the place of an older one", async () => {
  const said = [{ _id: "asked", at: "1" }] as Message[];
  // As a store answers: each read finds what's there by then.
  const read = {
    findOne: () => Promise.resolve(null),
    countDocuments: () => {
      const count = said.length;
      said.push({ _id: "meanwhile", at: "2" } as Message);
      return Promise.resolve(count);
    },
    find: () => ({
      sort: () => ({ limit: (n: number) => Promise.resolve(said.toReversed().slice(0, n)) }),
    }),
  };
  const db = { collection: () => read } as unknown as Parameters<typeof lineage>[0];
  const seen = await lineage(db, "t", { agent: "north", batched: true });
  assertEquals(seen.map((m) => m._id), ["asked", "meanwhile"]);
});
