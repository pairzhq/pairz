/**
 * Upgrades (`Feature.upgrades`): Actions that bring what older releases
 * stored to what this one reads. The owner runs each one a store hasn't
 * done, in order, to completion, as it starts: before any Processor
 * delivery, recovered or new, any timer and any request. What they write
 * reaches Processors once they're all done. Each runs once per store, and a
 * new store's are recorded done without running. One that fails stops the
 * owner from opening, and runs again, as the same call, at the next start.
 */
import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
  defineProcessor,
  type Features,
  manualClock,
  type Store,
} from "../mod.ts";
import { UPGRADES } from "../upgrades.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";

/** What ran, in order. */
let ran: string[] = [];
/** Whether the next upgrade that fails on purpose does. */
let failing = false;

/** The app as releases before had it: notes, a Processor that hears them, and a timer. */
const app = defineFeature({
  name: "notes",
  actions: {
    "note.add": defineAction({
      input: { type: "object" },
      run: (ctx, input: { text: string; at?: number }) =>
        ctx.as().transaction(async (tx) => {
          await tx.emit("note.added", { text: input.text });
          if (input.at) await tx.schedule("note.due", { text: input.text }, { at: input.at });
        }),
    }),
    "note.due": defineAction({
      input: { type: "object" },
      run: (_ctx, input: { text: string }) => void ran.push(`timer ${input.text}`),
    }),
  },
  events: { "note.added": { schema: { type: "object" } } },
});

/** Hears notes: added after it came, it reads the log from its start. */
const heard = defineFeature({
  name: "heard",
  processors: {
    "note.heard": defineProcessor({
      on: "note.added",
      run: (ctx, event) => void ran.push(`heard ${event.data.text}${ctx.retry ? " (again)" : ""}`),
    }),
  },
});

/** Two features' upgrades: each says it ran, and the first leaves a note, as one would write. */
const upgraded = (calls: Record<string, number> = {}) => [
  defineFeature({
    name: "first",
    actions: {
      "first.one": defineAction({
        input: { type: "object" },
        run: async (ctx, input: Record<string, unknown>) => {
          calls["first.one"] = (calls["first.one"] ?? 0) + 1;
          ran.push(`first.one ${JSON.stringify(input)}${ctx.retry ? " (again)" : ""}`);
          await ctx.as().emit("note.added", { text: "upgraded" });
        },
      }),
      "first.two": defineAction({
        run: (_ctx, input: unknown) => {
          calls["first.two"] = (calls["first.two"] ?? 0) + 1;
          ran.push(`first.two ${JSON.stringify(input)}`);
          if (failing) throw new Error("the old shape is missing a field");
        },
      }),
    },
    upgrades: ["first.one", "first.two"],
  }),
  defineFeature({
    name: "second",
    actions: {
      "second.one": defineAction({
        run: () => {
          calls["second.one"] = (calls["second.one"] ?? 0) + 1;
          ran.push("second.one");
        },
      }),
    },
    upgrades: ["second.one"],
  }),
];

/** Each kind of store, opened again by each runtime (one closing it closes it). */
const kinds: Record<
  string,
  () => { open: () => Store | Promise<Store>; done?: () => Promise<void> }
> = {
  memory: () => {
    const store = memoryStore();
    return { open: () => store };
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return { open: () => sqliteStore({ path }) };
  },
  pglite: () => {
    const pool = postgresPool({ url: ":memory:" });
    return {
      open: async () => postgresStore({ pool: await pool, schema: "app" }),
      done: async () => await (await pool).close(),
    };
  },
};

/** A runtime on `open`'s store, closed once `fn` is done. */
async function using(
  open: () => Store | Promise<Store>,
  features: Features,
  fn: (store: Store) => Promise<void>,
  clock = manualClock(Date.parse("2026-12-18T00:00:00.000Z")),
) {
  const store = await open();
  const runtime = await createRuntime({ store, features, clock });
  try {
    await runtime.idle();
    await fn(store);
  } finally {
    await runtime.close();
  }
  return runtime;
}

for (const [kind, make] of Object.entries(kinds)) {
  test(`${kind}: upgrades run first, in order, before what was left and any timer`, async () => {
    const { open, done } = make();
    ran = [];
    failing = false;
    const start = Date.parse("2026-12-18T00:00:00.000Z");
    try {
      // Before: a note no Processor heard yet, and a timer due as the owner starts again.
      const store = await open();
      const before = await createRuntime({ store, features: [app], clock: manualClock(start) });
      await before.call("note.add", { text: "left", at: start + 60_000 });
      await before.close();
      assertEquals(ran, []);

      // The deploy: its upgrades run, and nothing else, until they're done.
      const clock = manualClock(start + 120_000);
      const gate = Promise.withResolvers<void>();
      const held = defineFeature({
        name: "held",
        actions: {
          "held.wait": defineAction({
            run: async () => {
              ran.push("held.wait");
              await gate.promise;
            },
          }),
        },
        upgrades: ["held.wait"],
      });
      const starting = createRuntime({
        store: await open(),
        features: [app, heard, ...upgraded(), held],
        clock,
      });
      while (!ran.includes("held.wait")) await new Promise((resolve) => setTimeout(resolve, 5));
      await new Promise((resolve) => setTimeout(resolve, 50));
      assertEquals(ran, ["first.one {}", "first.two {}", "second.one", "held.wait"]);
      gate.resolve();
      const runtime = await starting;
      try {
        await runtime.idle();
        // Then what was left, the note an upgrade wrote (new, not a retry), and the timer.
        assertEquals(ran.slice(0, 4), [
          "first.one {}",
          "first.two {}",
          "second.one",
          "held.wait",
        ]);
        assertEquals(ran.slice(4).sort(), ["heard left (again)", "heard upgraded", "timer left"]);
        // Each one done, on record.
        const upgrades = await (await open()).find(UPGRADES, {});
        assertEquals(upgrades.map((u) => u._id).sort(), [
          "first.one",
          "first.two",
          "held.wait",
          "second.one",
        ]);
      } finally {
        await runtime.close();
      }
    } finally {
      await done?.();
    }
  });

  test(`${kind}: an upgrade runs once per store, and a new store's are done without running`, async () => {
    const { open, done } = make();
    ran = [];
    failing = false;
    try {
      // A new store: nothing an older release wrote, so nothing runs; they're recorded done.
      const calls: Record<string, number> = {};
      await using(open, [app, ...upgraded(calls)], async (store) => {
        assertEquals(calls, {});
        assertEquals((await store.find(UPGRADES, {})).map((u) => u._id).sort(), [
          "first.one",
          "first.two",
          "second.one",
        ]);
      });
      // It gains a record; started again, its upgrades are done already.
      const writer = await createRuntime({
        store: await open(),
        features: [app, ...upgraded(calls)],
      });
      await writer.call("note.add", { text: "kept" });
      await writer.close();
      await using(open, [app, ...upgraded(calls)], async () => {});
      assertEquals(calls, {});

      // An upgrade it hasn't done, as a later release brings it: it runs, once.
      const later = defineFeature({
        name: "later",
        actions: { "later.one": defineAction({ run: () => void ran.push("later.one") }) },
        upgrades: ["later.one"],
      });
      await using(open, [app, ...upgraded(calls), later], async () => {});
      await using(open, [app, ...upgraded(calls), later], async () => {});
      assertEquals(ran, ["later.one"]);
      assertEquals(calls, {});
    } finally {
      await done?.();
    }
  });

  test(`${kind}: a failing upgrade stops the owner from opening, and runs again next start`, async () => {
    const { open, done } = make();
    ran = [];
    try {
      const store = await open();
      const before = await createRuntime({ store, features: [app] });
      await before.call("note.add", { text: "left" });
      await before.close();

      failing = true;
      const calls: Record<string, number> = {};
      const deploy = await open();
      const error = await assertRejects(() =>
        createRuntime({ store: deploy, features: [app, heard, ...upgraded(calls)] })
      );
      assertStringIncludes((error as Error).message, 'Upgrade "first.two" failed');
      assertStringIncludes((error as Error).message, "the old shape is missing a field");
      assertEquals((error as { code?: string }).code, "upgrade_failed");
      // Nothing else ran: not the next upgrade, not the Processor.
      assertEquals(ran, ["first.one {}", "first.two {}"]);

      // Fixed, it opens: what completed answers from the record, what failed runs again.
      failing = false;
      ran = [];
      await using(open, [app, heard, ...upgraded(calls)], async (store) => {
        assertEquals(calls, { "first.one": 1, "first.two": 2, "second.one": 1 });
        assertEquals(ran.slice(0, 2), ["first.two {}", "second.one"]);
        // What the first try wrote was left before this start: read back, as anything left is.
        assertEquals(ran.slice(2).sort(), ["heard left (again)", "heard upgraded (again)"]);
        assertEquals((await store.find(UPGRADES, {})).length, 3);
      });
    } finally {
      await done?.();
    }
  });
}

test("an upgrade is an Action that's there, named once", async () => {
  await assertRejects(
    () =>
      createRuntime({
        store: memoryStore(),
        features: [defineFeature({ name: "a", upgrades: ["a.missing"] })],
      }),
    Error,
    'Upgrade "a.missing" names no Action',
  );
  await assertRejects(
    () =>
      createRuntime({
        store: memoryStore(),
        features: [...upgraded(), defineFeature({ name: "again", upgrades: ["second.one"] })],
      }),
    Error,
    'Duplicate upgrade "second.one"',
  );
});
