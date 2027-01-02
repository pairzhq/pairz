/**
 * Updates of one document at the same moment that no single statement can
 * make (`$setOnInsert`, `$min`, nested paths): each applies to what the one
 * before it left, in every store. Where one read a document it hadn't locked,
 * the other's write was lost. Upserts of a document that isn't there yet, at
 * the same moment: one makes it, and the others update it. Where each tried to
 * make it, all but one failed as its duplicate.
 */
import { assertEquals } from "@std/assert";
import type { Store, Update } from "../../runtime/store.ts";
import type { WriteOp } from "../../runtime/ops.ts";
import { memoryStore } from "../memory/mod.ts";
import { sqliteStore } from "../sql/sqlite/mod.ts";
import { postgresStore } from "../sql/postgres/mod.ts";
import { env, tempFile, temporary, test } from "../../testing/mod.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const schema = () => `t_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
const ROUNDS = 10;
const AT_ONCE = 6;

const adapters: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  pglite: () => postgresStore({ url: ":memory:" }),
  ...(POSTGRES
    ? { postgres: () => temporary(postgresStore({ url: POSTGRES, schema: schema() })) }
    : {}),
};

/** An update by the `i`-th of those at once, and what all of them leave of the document. */
const updates: Record<string, { update: (i: number) => Update; left: Record<string, unknown> }> = {
  "$setOnInsert beside $inc": {
    update: () => ({ $setOnInsert: { made: true }, $inc: { times: 1 } }),
    left: { times: AT_ONCE },
  },
  "$inc of a nested path": {
    update: () => ({ $inc: { "by.day": 1 } }),
    left: { times: 0, by: { day: AT_ONCE } },
  },
  "$push of a nested path": {
    update: (i) => ({ $push: { "by.who": i } }),
    left: { times: 0, by: { who: Array.from({ length: AT_ONCE }, (_, i) => i) } },
  },
  "$max": {
    update: (i) => ({ $max: { most: i }, $inc: { times: 1 } }),
    left: { times: AT_ONCE, most: AT_ONCE - 1 },
  },
};

const sorted = ({ by, ...doc }: Record<string, unknown>): Record<string, unknown> => {
  const { who, ...rest } = (by ?? {}) as { who?: number[] };
  return { ...doc, ...(by ? { by: { ...rest, ...(who ? { who: who.sort() } : {}) } } : {}) };
};

for (const [name, make] of Object.entries(adapters)) {
  for (const [what, { update, left }] of Object.entries(updates)) {
    test(`${name}: ${what}, of one document at once, loses nothing`, async () => {
      const store = await make();
      try {
        const { epoch } = await store.open();
        for (let round = 0; round < ROUNDS; round++) {
          const _id = `d${round}`;
          await store.transaction(epoch, (tx) => tx.insert("doc", [{ _id, times: 0 }]));
          await Promise.all(
            Array.from({ length: AT_ONCE }, (_, i) =>
              store.transaction(epoch, async (tx) => {
                await tx.update("doc", { _id }, update(i));
                // The rest of its transaction takes a moment, as a turn's does.
                await new Promise((r) => setTimeout(r, 1));
              })),
          );
          assertEquals(sorted((await store.findOne("doc", { _id }))!), { _id, ...left });
        }
      } finally {
        await store.close();
      }
    });
  }

  const _id = "new";
  const upserts: Record<string, { op: (i: number) => WriteOp; left: Record<string, unknown> }> = {
    "one statement's update": {
      op: () => ({
        op: "update",
        collection: "doc",
        filter: { _id },
        update: { $inc: { times: 1 } },
        options: { upsert: true },
      }),
      left: { times: AT_ONCE },
    },
    "a read, then a write": {
      op: () => ({
        op: "update",
        collection: "doc",
        filter: { _id },
        update: { $setOnInsert: { made: true }, $inc: { times: 1 } },
        options: { upsert: true },
      }),
      left: { times: AT_ONCE, made: true },
    },
    "a replacement": {
      op: () => ({
        op: "replace",
        collection: "doc",
        filter: { _id },
        doc: { _id, whole: true },
        options: { upsert: true },
      }),
      left: { whole: true },
    },
  };
  for (const [what, { op, left }] of Object.entries(upserts)) {
    test(`${name}: ${what} that upserts one new document at once makes it once, and loses nothing`, async () => {
      const store = await make();
      try {
        const { epoch } = await store.open();
        /** As the owner writes: one command where the store can, else a transaction. */
        const alone = (write: WriteOp) =>
          store.command?.(epoch, { steps: [{ write, record: true }], blobs: [] }) ?? within(write);
        const within = (write: WriteOp) =>
          store.transaction(epoch, async (tx) => {
            if (write.op === "update") {
              await tx.update("doc", write.filter, write.update, write.options);
            }
            if (write.op === "replace") {
              await tx.replace("doc", write.filter, write.doc, write.options);
            }
            await new Promise((r) => setTimeout(r, 1));
          });
        for (const write of [alone, within]) {
          for (let round = 0; round < ROUNDS; round++) {
            await store.transaction(epoch, (tx) => tx.delete("doc", { _id }));
            await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => write(op(i))));
            assertEquals(await store.findOne("doc", { _id }), { _id, ...left });
          }
          // One the filter misses is still another's: refused, and as it was.
          const missed = { ...op(0), filter: { _id, gone: true } } as WriteOp;
          const refused = await Promise.resolve(write(missed)).catch((error) => error);
          assertEquals((refused as { code?: string }).code, "duplicate_key");
          assertEquals(await store.findOne("doc", { _id }), { _id, ...left });
        }
      } finally {
        await store.close();
      }
    });
  }

  test(`${name}: many documents updated at once, in either order, wait for one another`, async () => {
    const store = await make();
    try {
      const { epoch } = await store.open();
      const ids = Array.from({ length: 20 }, (_, i) => `d${i}`);
      await store.transaction(
        epoch,
        (tx) => tx.insert("doc", ids.map((_id) => ({ _id, times: 0, by: {} }))),
      );
      // Half as one statement, half read first: they lock in the same order, so none is a deadlock.
      await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          store.transaction(epoch, (tx) =>
            tx.update(
              "doc",
              { _id: { $in: i % 3 ? ids : [...ids].reverse() } },
              i % 2 ? { $inc: { times: 1 } } : { $inc: { "by.n": 1 } },
              { many: true },
            ))),
      );
      const docs = await store.find("doc");
      assertEquals(docs.map(({ times, by }) => [times, by]), ids.map(() => [6, { n: 6 }]));
    } finally {
      await store.close();
    }
  });

  test(`${name}: commits at once save positions in whichever order they have them`, async () => {
    const store = await make();
    try {
      const { epoch } = await store.open();
      const names = Array.from({ length: 40 }, (_, i) => `p${i}`);
      const all = (order: string[], seq: number) =>
        Object.fromEntries(order.map((name) => [name, seq]));
      for (let round = 1; round <= 10; round++) {
        await Promise.all(
          Array.from({ length: 8 }, (_, i) =>
            store.transaction(
              epoch,
              (tx) => tx.insert("doc", [{ _id: `${round}.${i}`, times: 0 }]),
              { positions: all(i % 2 ? names : [...names].reverse(), round) },
            )),
        );
      }
      assertEquals(await store.positions(), all(names, 10));
    } finally {
      await store.close();
    }
  });
}
