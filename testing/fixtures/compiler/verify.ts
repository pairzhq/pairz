import assert from "node:assert/strict";
import { createRuntime, defineAction, defineFeature } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { features } from "./app.ts";

const runtime = await createRuntime({
  store: memoryStore(),
  features: [
    ...features(),
    defineFeature({
      name: "test-writes",
      actions: {
        "invoice.testInsert": defineAction({
          run: (ctx) => ctx.db.collection("invoice").insertOne({ customerId: "west", quantity: 0 }),
        }),
        "invoice.testUpdate": defineAction({
          run: (ctx) => ctx.db.collection("invoice").updateOne({}, { $set: { quantity: "many" } }),
        }),
      },
    }),
  ],
});
try {
  const caller = { actor: { kind: "person", id: "buyer" } };
  const { insertedId } = await runtime.call<{ insertedId: string }>("invoice.issue", {
    customerId: "west",
    quantity: 2,
  }, caller);
  assert.deepEqual(await runtime.query("invoice.customers"), [["WEST", insertedId.toUpperCase()]]);
  const invalid = { code: "invalid", detail: { field: "quantity" } };
  await assert.rejects(runtime.call("invoice.issue", { customerId: "west", quantity: 0 }, caller), {
    ...invalid,
    message: /action "invoice.issue" input/,
  });
  // A query's typed params check an outside caller's, and a hand-written input wins.
  assert.equal(await runtime.query("invoice.billed", { customerId: "west" }, caller), 1);
  await assert.rejects(runtime.query("invoice.billed", { customerId: 1 }, caller), {
    code: "invalid",
    detail: { field: "customerId" },
    message: /query "invoice.billed" params/,
  });
  await assert.rejects(runtime.query("order.counted", {}, caller), { code: "invalid" });
  assert.equal(await runtime.query("order.counted", { shipped: true }, caller), 0);
  assert.deepEqual(await runtime.query("order.latest", { limit: 1, extra: true }, caller), []);
  // These test Actions are local to this runtime, outside the app's generated names.
  // @ts-expect-error Local test Action.
  await assert.rejects(runtime.call("invoice.testInsert"), invalid);
  // @ts-expect-error Local test Action.
  await assert.rejects(runtime.call("invoice.testUpdate"), invalid);
} finally {
  await runtime.close();
}
