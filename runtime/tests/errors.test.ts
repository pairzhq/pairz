/**
 * Failures: a public one says its message to any caller, and stays public
 * from job to job (an Action's failure reaching its caller); any other is
 * not public, whatever its code. The status one asks for goes with it too,
 * and its `detail` (the field it's about) to REST and to a browser.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  failure,
  isPublic,
} from "../mod.ts";
import { connect } from "../client.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { failure as wired, raise } from "../wire.ts";
import { refusedField } from "../../hosts/web/toolkit/refusal.ts";
import { test, TEST_ACTOR, testWho, ticketFor } from "../../testing/mod.ts";

test("a failure is public only when made so; a code alone isn't", () => {
  assert(isPublic(failure("not_now", "Search first.", { public: true })));
  assert(!isPublic(failure("not_now", "Search first.")));
  assert(!isPublic(Object.assign(new Error("ECONNREFUSED"), { code: "ECONNREFUSED" })));
  assert(!isPublic(null) && !isPublic("text"));
  const carried = raise(wired(failure("not_now", "Search first.", { public: true })));
  assertEquals([carried.message, (carried as { code?: string }).code, isPublic(carried)], [
    "Search first.",
    "not_now",
    true,
  ]);
  assert(!isPublic(raise(wired(failure("conflict", "inside")))));
});

test("the status a failure asks the REST API for goes with it, from job to job", () => {
  const carried = raise(wired(failure("taken", "Taken.", { status: 409 }))) as { status?: number };
  assertEquals(carried.status, 409);
  // Only an HTTP error status: anything else on an error isn't carried as one.
  const odd = raise(wired(Object.assign(new Error("x"), { code: "x", status: 200 })));
  assertEquals((odd as { status?: number }).status, undefined);
});

test("an Action's public failure reaches its caller public", async () => {
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [
      defineFeature({
        name: "refuses",
        actions: {
          "refuses.now": {
            input: { type: "object" },
            run: () => {
              throw failure("not_now", "Not yet.", { public: true });
            },
          },
        },
      }),
    ],
  });
  try {
    const error = await assertRejects(() => runtime.call("refuses.now", {}));
    assert(isPublic(error));
  } finally {
    await runtime.close();
  }
});

/** An Action's refusal about one field: words for anyone, and the field a form shows it by. */
const unnamed = () =>
  failure("invalid", "Give the name.", { public: true, detail: { field: "name" } });

test("a failure's detail is the property everything reads, as one assigned after", () => {
  const given = unnamed();
  assertEquals(given.detail, { field: "name" });
  const assigned = Object.assign(failure("invalid", "Give the name.", { public: true }), {
    detail: { field: "name" },
  });
  assertEquals(wired(given), wired(assigned));
  assertEquals(refusedField(raise(wired(given))), "name");
  assert(!("detail" in failure("invalid", "Give the name.")));
});

test("an Action's detail reaches its caller: over REST when public, and in a browser", async () => {
  const topic = `errors.${crypto.randomUUID()}`;
  const names = defineFeature({
    name: "names",
    actions: {
      "names.add": defineAction({
        allow: () => true,
        input: { type: "object" },
        run: () => {
          throw unnamed();
        },
      }),
      "names.inside": defineAction({
        allow: () => true,
        input: { type: "object" },
        run: () => {
          throw failure("invalid", "Inside.", { detail: { field: "name" } });
        },
      }),
    },
  });
  const rt = await createRuntime({
    store: memoryStore(),
    features: [names, testWho],
    transports: [{ type: "in-process", config: { topic } }],
  });
  const ana: Actor = { kind: "person", id: "ana" };
  const browser = connect({
    transport: { type: "in-process", config: { topic } },
    ticket: () => ticketFor(rt, ana),
    features: [],
  });
  const rest = async (name: string) => {
    const response = await rt.fetch(
      new Request(`http://localhost/api/actions/${name}`, {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json", [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
    return [response.status, (await response.json()).error];
  };
  try {
    assertEquals(await rest("names.add"), [
      400,
      { code: "invalid", message: "Give the name.", detail: { field: "name" } },
    ]);
    // Not public: REST says no more than its words.
    assertEquals(await rest("names.inside"), [400, { code: "invalid", message: "Inside." }]);
    await browser.ready;
    const refused = await assertRejects(() => browser.call("names.add", {}));
    assert(isPublic(refused));
    assertEquals(refusedField(refused), "name");
  } finally {
    await browser.close();
    await rt.close();
  }
});
