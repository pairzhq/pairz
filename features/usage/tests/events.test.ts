/**
 * What was used lives on the events of the work that used it, whatever store
 * keeps them: a step that fails, or that someone stops, keeps what it used; an
 * older release's documents, moved, count as any use; totals by day and agent
 * come to the sum of the entries, before and after a restart, and once whole
 * days are rolled up; and a use is corrected once, by who may, with an event of
 * its own that every total it's in follows. On memory, SQLite and PostgreSQL.
 */
import { assert, assertAlmostEquals, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Event,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { withLatency } from "../../../stores/latency/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import usage, { type UsageRecord } from "../mod.ts";
import { env, tempFile, test } from "../../../testing/mod.ts";
import { says } from "./says.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const staff: Actor = { kind: "person", id: "sam", staff: true };

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** A store each opening finds again as it was left. */
type Kept = { open(): Promise<Store>; done(): Promise<void> };
const STORES: Record<string, () => Promise<Kept>> = {
  memory: () => {
    const store = memoryStore();
    return Promise.resolve({ open: () => Promise.resolve(store), done: () => Promise.resolve() });
  },
  sqlite: () => {
    const path = tempFile();
    return Promise.resolve({ open: () => sqliteStore({ path }), done: () => Promise.resolve() });
  },
  ...(POSTGRES
    ? {
      postgres: async () => {
        const pool = await postgresPool({ url: POSTGRES });
        const schema = `used_${crypto.randomUUID().slice(0, 8)}`;
        return {
          open: () => postgresStore({ pool, schema, tenant: "org" }),
          done: () => pool.close(),
        };
      },
    }
    : {}),
};

/** When its agent's model has begun to answer, for a test that stops it. */
let begun = Promise.withResolvers<void>();
const script: LlmAdapter = {
  async *generate({ messages, signal }) {
    const last = messages.findLast((m) => m.role === "user");
    const asked = last && "text" in last ? String(last.text) : "";
    yield { type: "text", text: "Well, " };
    if (asked.includes("wait")) {
      begun.resolve();
      await new Promise((_, no) =>
        signal!.addEventListener("abort", () => no(signal!.reason), { once: true })
      );
    }
    yield { type: "usage", input: 1_000_000, output: 100_000 };
    if (asked.includes("break")) throw Object.assign(new Error("no such luck"), { status: 400 });
    yield { type: "text", text: "done." };
  },
};

const app = defineFeature({
  name: "app",
  adapters: { llm: { script } },
  resources: {
    provider: { script: { adapter: "script" } },
    cost: { "script/*": { input: 1, output: 2 }, "mail/*": { calls: 0.5, per: 1 } },
    price: { "*": { margin: 0.5 } },
    agents: { lead: { instructions: "Hi.", model: "script/lead", default: true } },
  },
});

const started = async (kept: Kept) =>
  await createRuntime({ store: await kept.open(), features: [models, chat, usage, says, app] });

const each = (name: string, fn: (kept: Kept) => Promise<void>) => {
  for (const [store, make] of Object.entries(STORES)) {
    test(`${store}: ${name}`, async () => {
      const kept = await make();
      try {
        await fn(kept);
      } finally {
        await kept.done();
      }
    });
  }
};

const uses = (rt: Runtime) => rt.query<UsageRecord[]>("usage.list", { limit: 10_000 });
type Row = { key: { day?: string; "tags.agent"?: string }; cost?: number; price?: number };
/** What each day and agent comes to, from `usage.totals`, and as the entries add up. */
async function totaled(rt: Runtime) {
  const by = (rows: { key: string; cost?: number; price?: number }[]) => {
    const sums = new Map<string, { cost: number; price: number }>();
    for (const { key, cost, price } of rows) {
      const sum = sums.get(key) ?? { cost: 0, price: 0 };
      sums.set(key, { cost: sum.cost + (cost ?? 0), price: sum.price + (price ?? 0) });
    }
    return sums;
  };
  const totals = by(
    (await rt.query<Row[]>("usage.totals", { by: ["day", "tags.agent"] }))
      .map((t) => ({ ...t, key: `${t.key.day} ${t.key["tags.agent"] ?? "-"}` })),
  );
  const entries = by(
    (await uses(rt)).map((u) => ({
      key: `${u.at.slice(0, 10)} ${u.tags?.agent ?? "-"}`,
      cost: u.cost,
      price: u.price,
    })),
  );
  return { totals, entries };
}
const agree = async (rt: Runtime, when: string) => {
  const { totals, entries } = await totaled(rt);
  assertEquals([...totals.keys()].sort(), [...entries.keys()].sort(), when);
  for (const [key, sum] of entries) {
    assertAlmostEquals(totals.get(key)!.cost, sum.cost, 1e-9, `${when}: ${key}`);
    assertAlmostEquals(totals.get(key)!.price, sum.price, 1e-9, `${when}: ${key}`);
  }
  return totals;
};

each("a step that fails keeps what it used, and one that's stopped, that it was", async (kept) => {
  const rt = await started(kept);
  const log: Event[] = [];
  rt.subscribe((item) => void (item.kind === "event" && log.push(item.event)));
  try {
    const ask = (text: string) =>
      rt.call<{ thread: string }>("chat.send", { text }, { actor: ana });
    const broken = await ask("break");
    await rt.idle();
    const [failed] = await uses(rt);
    assertEquals(failed.quantities, { input: 1_000_000, output: 100_000 });
    assertEquals([failed.tags?.agent, failed.tags?.thread, failed.tags?.person], [
      "lead",
      broken.thread,
      "ana",
    ]);
    assertAlmostEquals(failed.price!, 2.4);
    // On that step's own end, which says it failed.
    const end = log.find((e) => e.id === failed.event)!;
    assertEquals([end.type, end.data.action], ["action.failed", "chat.step"]);

    begun = Promise.withResolvers();
    const waiting = await ask("wait");
    await begun.promise;
    await rt.call("chat.stop", { thread: waiting.thread }, { actor: ana });
    await rt.idle();
    const [stopped] = await uses(rt);
    assertEquals([
      stopped.failed,
      stopped.quantities,
      stopped.price,
      stopped.tags?.thread,
      stopped.tags?.agent,
    ], [true, {}, undefined, waiting.thread, "lead"]);
    // It's no use to count, or charge: the ones the failing step made (it's tried again) are.
    const [all] = await rt.query<{ uses: number; price: number }[]>("usage.totals", {});
    const known = (await uses(rt)).filter((u) => !u.failed);
    assertEquals(all.uses, known.length);
    assertAlmostEquals(all.price, 2.4 * known.length);
  } finally {
    await rt.close();
  }
});

each(
  "totals by day and agent are the entries' sums: moved, live, after a restart, rolled up",
  async (kept) => {
    const first = await kept.open();
    const { epoch } = await first.open();
    const agents = ["north", "east", undefined];
    await first.transaction(epoch, (tx) =>
      tx.insert(
        "usage",
        Array.from({ length: 60 }, (_, i) => ({
          _id: `u${i}`,
          meter: i % 2 ? "llm" : "mail",
          subject: "script/lead",
          quantities: { input: i },
          cost: Math.round(1e8 * i / 700) / 1e8,
          ...(i % 5
            ? { price: Math.round(1e8 * i / 350) / 1e8, rated: { cost: "app", price: "app" } }
            : {}),
          tags: { person: "ana", ...(agents[i % 3] ? { agent: agents[i % 3] } : {}) },
          at: new Date(Date.UTC(2026, 9, 1 + i % 20, 12)).toISOString(),
        })),
      ));
    await first.close();
    let rt = await started(kept);
    const say = (agent: string, day: string, calls: number) =>
      rt.call("use.say", {
        type: "mail",
        subject: "mail/send",
        quantities: { calls },
        at: `${day}T09:00:00.000Z`,
        tags: { agent },
      });
    try {
      assertEquals((await agree(rt, "moved")).size, 60);
      for (let i = 0; i < 12; i++) {
        await say(
          i % 2 ? "north" : "west",
          `2026-10-${String(15 + i % 4).padStart(2, "0")}`,
          i + 1,
        );
      }
      await rt.call("use.say", { type: "mail", subject: "mail/send", quantities: { calls: 3 } });
      const before = await agree(rt, "live");
      await rt.close();
      rt = await started(kept);
      assertEquals(await agree(rt, "after a restart"), before);
      await rt.call("usage.close", {});
      for (const [key, sum] of await agree(rt, "rolled up")) {
        assertAlmostEquals(sum.price, before.get(key)!.price, 1e-9, key);
      }
      // A person sees their own, at its price.
      const [mine] = await rt.query<Record<string, unknown>[]>("usage.totals", {}, { actor: ana });
      assert(typeof mine.price === "number" && !("cost" in mine) && !("costs" in mine));
    } finally {
      await rt.close();
    }
  },
);

each("a use is corrected once, by who may, and every total it's in follows", async (kept) => {
  const rt = await started(kept);
  const corrections = async () =>
    (await rt.query<UsageRecord[]>("usage.list", {})).filter((u) => u.corrects);
  const total = async (filter: Record<string, unknown>) => {
    const [t] = await rt.query<{ cost: number; price: number; uses: number }[]>("usage.totals", {
      filter,
    });
    return t;
  };
  try {
    for (const [agent, person, calls] of [["north", "ana", 5], ["north", "bob", 1]] as const) {
      await rt.call("use.say", {
        type: "mail",
        subject: "mail/send",
        quantities: { calls },
        tags: { agent, person },
      });
    }
    // Nothing prices this one: it's put right later.
    await rt.call("use.say", {
      type: "tax",
      subject: "stamp",
      quantities: { calls: 1 },
      tags: { agent: "east" },
    });
    const was = (await uses(rt)).find((u) => u.price === 5)!;
    const correct = (input: Record<string, unknown>, actor?: Actor) =>
      rt.call<{ price: number; cost: number; done: boolean }>(
        "usage.correct",
        input,
        actor ? { actor } : {},
      );
    for (const actor of [ana, bob, { kind: "agent", id: "north", for: staff } as Actor]) {
      await assertRejects(() => correct({ entry: was._id }, actor), Error);
    }
    assertEquals((await corrections()).length, 0);
    // Asked at once and again: one refund, on one event.
    const answers = await Promise.all([
      correct({ entry: was._id, reason: "It failed" }, staff),
      correct({ entry: was._id }),
    ]);
    assertEquals(answers.map((a) => a.price), [-5, -5]);
    assertEquals(await correct({ entry: was._id }, staff), { price: -5, cost: 0, done: false });
    const [refund, ...more] = await corrections();
    assertEquals(more, []);
    assertEquals([refund.corrects, refund.price, refund.tags, refund.quantities], [
      was._id,
      -5,
      was.tags,
      {},
    ]);
    assertEquals((await uses(rt)).find((u) => u._id === was._id), was, "the use stays as it was");
    const north = await total({ "tags.agent": "north" });
    assertAlmostEquals(north.price, 1);
    assertAlmostEquals(north.cost, 3);
    assertEquals(north.uses, 2, "a refund isn't a use");
    assertAlmostEquals((await total({ "tags.person": "ana" })).price, 0);
    await agree(rt, "with a refund");
    // One nothing had priced: what it cost, and what it's charged.
    const stamp = (await uses(rt)).find((u) => u.type === "tax")!;
    assertEquals(stamp.unpriced?.includes("cost"), true);
    await correct({ entry: stamp._id, cost: 2, price: 3 });
    const east = await total({ "tags.agent": "east" });
    assertEquals([east.cost, east.price], [2, 3]);
    await assertRejects(() => correct({ entry: refund._id }), Error, "correction itself");
    await assertRejects(() => correct({ entry: "none#0" }), Error, "No such use");
  } finally {
    await rt.close();
  }
});

test("a use corrected twice at one moment, to other amounts: each answers what's kept", async () => {
  const store = withLatency(memoryStore(), 5);
  const rt = await started({ open: () => Promise.resolve(store), done: () => Promise.resolve() });
  try {
    await rt.call("use.say", { type: "mail", subject: "mail/send", quantities: { calls: 5 } });
    const [{ _id: entry }] = await uses(rt);
    const told = await Promise.all(
      [1, 2].map((price) =>
        rt.call<{ price: number; done: boolean }>("usage.correct", { entry, price })
      ),
    );
    const [kept] = (await uses(rt)).filter((u) => u.corrects);
    assertEquals(told.map((one) => one.price), [kept.price, kept.price]);
    assertEquals(told.filter((one) => one.done).length, 1);
  } finally {
    await rt.close();
  }
});
