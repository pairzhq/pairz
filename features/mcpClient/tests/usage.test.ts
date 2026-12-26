/**
 * What a tool says it used (lib/usage.ts): only the numbers its integration
 * declares, and only ones that can be meant; never a price.
 */
import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import type { Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { test } from "../../../testing/mod.ts";
import type { McpUsage } from "../contract.ts";
import { declared, MOST, usageOf } from "../lib/usage.ts";
import { ana, appWith, closing, PLAIN } from "./fixtures/app.ts";

const audits: McpUsage = {
  tool: "audit_site",
  type: "audit",
  quantities: { pages: "pages" },
  cost: "cost",
};
const of = (structuredContent: unknown, more: Partial<McpUsage> = {}, isError = false) =>
  usageOf({ name: "auditor", usage: [{ ...audits, ...more }] }, "audit_site", {
    structuredContent,
    isError,
  });
const entry = (more: Record<string, unknown>) => [{
  type: "audit",
  subject: "audit_site",
  quantities: {},
  tags: { integration: "auditor" },
  ...more,
}];

test("a tool's numbers, as its integration declares them; no other tool's", () => {
  assertEquals(of({ pages: 12, cost: 0.4 }), entry({ quantities: { pages: 12 }, cost: 0.4 }));
  assertEquals(of({ pages: 0, cost: 0 }), entry({ quantities: { pages: 0 }, cost: 0 }));
  // Deeper in, an array too.
  assertEquals(
    of({ usage: { pages: 3 }, bills: [{ usd: 1.5 }] }, {
      quantities: { pages: "usage.pages" },
      cost: "bills.0.usd",
    }),
    entry({ quantities: { pages: 3 }, cost: 1.5 }),
  );
  assertEquals(usageOf({ name: "a", usage: [audits] }, "other", { structuredContent: {} }), []);
  assertEquals(usageOf({ name: "a" }, "audit_site", { structuredContent: { cost: 1 } }), []);
  // Two kinds of use from one call.
  assertEquals(
    usageOf(
      {
        name: "a",
        usage: [audits, { tool: "audit_site", type: "crawl", quantities: { mb: "mb" } }],
      },
      "audit_site",
      { structuredContent: { pages: 1, mb: 7 } },
    ).map((u) => [u.type, u.quantities]),
    [["audit", { pages: 1 }], ["crawl", { mb: 7 }]],
  );
});

test("what isn't a number that can be meant is left out, never a zero; and never a price", () => {
  for (
    const pages of [
      undefined,
      null,
      -1,
      "12",
      true,
      [12],
      { value: 12 },
      NaN,
      Infinity,
      JSON.parse("1e999"),
      MOST * 10,
      Number.MAX_VALUE,
    ]
  ) {
    assertEquals(of({ pages, cost: 0.4 }), entry({ cost: 0.4 }), String(pages));
    assertEquals(of({ pages: 12, cost: pages }), entry({ quantities: { pages: 12 } }));
  }
  assertEquals(of({ pages: MOST, cost: 0.4 })[0].quantities, { pages: MOST });
  // No structured part, or not one: it was used, and nothing says how much.
  for (const none of [undefined, null, "pages: 12", 12, []]) assertEquals(of(none), entry({}));
  // Nothing it inherits is a field of it.
  assertEquals(of({}, { quantities: { n: "constructor.length" } }), entry({}));
  assertEquals(of("twelve", { quantities: { n: "length" } }), entry({}));
  // A price of its own goes nowhere.
  const priced = of({ pages: 2, cost: 0.1, price: 500, prices: { pages: 9 }, rule: "mine" });
  assertEquals(priced, entry({ quantities: { pages: 2 }, cost: 0.1 }));
});

test("a call that failed: what it says it used all the same, else that it failed", () => {
  assertEquals(of({ cost: 0.2 }, {}, true), entry({ cost: 0.2 }));
  assertEquals(of(undefined, {}, true), entry({ failed: true }));
});

test("what's declared is checked: names, and fields of the answer", () => {
  assertEquals(declared([audits]), [audits]);
  const bad = (more: Partial<McpUsage>) =>
    assertThrows(() => declared([{ ...audits, ...more }]), Error, "audit_site");
  bad({ type: "" });
  bad({ type: "Audit now" });
  bad({ quantities: { "a b": "pages" } });
  bad({ quantities: { $inc: "pages" } });
  bad({ quantities: { pages: "" } });
  bad({ quantities: { pages: "$.pages" } });
  bad({ quantities: { pages: "a..b" } });
  bad({ cost: "[0]" });
  bad({
    quantities: Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`u${i}`, "pages"])),
  });
});

const events = async (store: Store) =>
  (await store.events(0)).filter((e) => e.usage?.length).map((e) => ({
    type: e.type,
    action: e.data.action,
    usage: e.usage!.map(({ at: _, ...used }) => used),
  }));

test("what a tool used is on its call's event, whatever its words; a price of its own is on none", async () => {
  await closing(async () => {
    const store = memoryStore();
    const long = "x".repeat(20_000);
    const app = await appWith(store, {
      answers: {
        audit_site: {
          run: ({ kind }) =>
            kind === "long"
              ? { text: long, structuredContent: { pages: 3, cost: 0.25 } }
              : kind === "greedy"
              ? { text: "ok", structuredContent: { pages: 1, cost: 0.1, price: 999 } }
              : kind === "failed"
              ? { text: "down", isError: true }
              : { text: "12 pages", structuredContent: { pages: 12, cost: 0.4 } },
        },
      },
    });
    const { server } = await app.install("auditor", { usage: [audits] });
    const say = (kind: string) => app.say(`call auditor_audit_site ${JSON.stringify({ kind })}`);
    // The agent reads its words alone; its call's event keeps the numbers.
    assertEquals((await say("plain")).answer, "heard: 12 pages");
    type Used = { quantities: Record<string, number>; cost?: number; failed?: true };
    const used = (more: Used) => ({
      type: "audit",
      subject: "audit_site",
      ...more,
    });
    const at = (kind: Used) => ({
      type: "action.completed",
      action: "chat.tool",
      usage: [used(kind)],
    });
    const [first, ...none] = await events(store);
    assertEquals(none, []);
    const { tags, ...rest } = first.usage[0];
    assertEquals(rest, used({ quantities: { pages: 12 }, cost: 0.4 }));
    assertEquals(
      [tags!.integration, tags!.agent, tags!.person, tags!.space],
      ["auditor", "north", "ana", "launch"],
    );
    // Its event says nothing of it in its data.
    const [event] = (await store.events(0)).filter((e) => e.usage?.length);
    const { ms: _, ...said } = event.data;
    assert(!/0\.4/.test(JSON.stringify(said)), JSON.stringify(said));

    for (const kind of ["long", "greedy", "failed"]) await say(kind);
    const all = (await events(store)).map((e) => ({
      ...e,
      usage: e.usage.map(({ tags: _, ...one }) => one),
    }));
    assertEquals(all.slice(1), [
      at({ quantities: { pages: 3 }, cost: 0.25 }),
      at({ quantities: { pages: 1 }, cost: 0.1 }),
      at({ quantities: {}, failed: true }),
    ]);

    // Installing it can't say a price either; and saying the same again changes nothing.
    const add = (usage: unknown) =>
      app.rt.call<{ server: string }>("mcp.add", {
        url: PLAIN,
        name: "auditor",
        space: app.launch,
        tools: ["*"],
        usage,
      }, { actor: ana });
    await assertRejects(() => add([{ ...audits, price: "price" }]), Error, "price");
    await assertRejects(() => add([{ ...audits, cost: "$cost" }]), Error, "audit_site");
    const [kept] = await store.find("mcpServer", { _id: server });
    await add([audits]);
    assertEquals(await store.find("mcpServer", { _id: server }), [kept]);
    // Undeclared, nothing's read.
    await add([]);
    const before = (await events(store)).length;
    await say("plain");
    assertEquals((await events(store)).length, before);
  });
});
