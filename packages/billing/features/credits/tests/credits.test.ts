/**
 * Credits: an org starts with its trial, spends it, and is stopped in plain
 * words; gifts, budgets, waivers, codes, plans and payments change that, each
 * by who may; what's left is known without reading what was used, and stays
 * right across executors and restarts; at zero nothing that costs money
 * starts, whatever its price; what nobody is charged for has a limit of its
 * own; and with limits off, nothing starts.
 */
import { assert, assertAlmostEquals, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  type Feature,
  grant,
  type Store,
  type Use,
} from "pairz";
import { postgresPool, postgresStore } from "pairz/stores/postgres";
import { sqliteStore } from "pairz/stores/sqlite";
import models, { type LlmAdapter } from "pairz/features/models";
import { chat, type Message } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { usage, type UsageRecord } from "pairz/features/usage";
import { use } from "pairz/features/usage/contract";
import { credits } from "../mod.ts";
import type { Left } from "../collections/billingRoom.ts";
import { leftOf } from "../lib/standing.ts";
import { monthOf, periodOf, walk } from "../lib/walk.ts";
import { env, tempFile, test } from "pairz/testing";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const staff: Actor = { kind: "person", id: "sam", staff: true };

/** A model that costs $1 a call at a margin of 0; `calls`: those it took. */
let calls = 0;
let retried = 0;
/** What its calls wait for before they answer, when a test sets it. */
let hold: Promise<void> | undefined;
const script: LlmAdapter = {
  async *generate() {
    calls++;
    await hold;
    yield { type: "text", text: "done" };
    yield { type: "usage", input: 1_000_000, output: 0 };
  },
};

const app = (settings: Record<string, unknown> = {}, resources: Record<string, unknown> = {}) =>
  defineFeature({
    name: "app",
    adapters: { llm: { script } },
    resources: {
      provider: {
        script: { adapter: "script" },
        plan: { adapter: "script", tags: { paid: "subscription" } },
      },
      cost: { "script/*": { input: 1 }, "plan/*": { input: 0 } },
      price: { "script/free": { input: 0 } },
      agents: {
        free: { instructions: "Hi.", model: "script/free" },
        lead: { instructions: "Hi.", model: "script/m", default: true },
        chain: { instructions: "Hi.", model: ["script/m", "plan/m"] },
      },
      shared: { thread: {}, message: {} },
      billing: {
        plans: {
          free: { title: "Free", credits: { once: 2 } },
          team: { title: "Team", seat: { price: 20, currency: "usd" }, credits: { perSeat: 10 } },
        },
        ...settings,
      },
      ...resources,
    },
    processors: {
      retries: { on: "processor.retried", run: () => void retried++ },
    },
    actions: {
      "test.use": defineAction({
        input: { type: "object" },
        run: (ctx, input) => use(ctx, input as Use),
      }),
      "test.fails": defineAction({
        input: { type: "object" },
        run: async (ctx, input) => {
          await use(ctx, input as Use);
          throw new Error("no");
        },
      }),
      // A use as it's saved, priced by whoever says it.
      "test.priced": defineAction({
        input: { type: "object" },
        run: (ctx, input) => ctx.use(input as Use),
      }),
      // What memory says is left, as every check reads it.
      "test.left": defineAction({ record: false, run: async (ctx) => await leftOf(ctx) ?? null }),
      // As if its date had come.
      "test.due": defineAction({
        run: (ctx) =>
          ctx.as().db.collection("billingRoom").updateOne({ _id: "room" }, {
            $set: { "left.until": new Date(0).toISOString() },
          }),
      }),
      "test.all": defineAction({
        input: { type: "object", properties: { collection: { type: "string" } } },
        run: (ctx, input) => ctx.as().db.collection(input.collection!).find({}),
      }),
      "test.generate": defineAction({
        input: { type: "object", properties: { purpose: { type: "string" } } },
        run: (ctx, input) =>
          ctx.call("llm.generate", {
            model: "script/m",
            messages: [{ role: "user", content: "hi" }],
            ...(input.purpose ? { tags: { purpose: input.purpose } } : {}),
          }),
      }),
    },
  });

type Rt = Awaited<ReturnType<typeof createRuntime>>;

async function started(
  store: Store,
  settings: Record<string, unknown> = {},
  more: {
    executors?: number;
    features?: Feature[];
    resources?: Record<string, unknown>;
    /** The feature itself, with a part of it replaced. */
    credits?: Feature;
  } = {},
) {
  const rt = await createRuntime({
    store,
    executors: more.executors ?? 1,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      usage,
      more.credits ?? credits,
      app(settings, more.resources),
      ...(more.features ?? []),
    ],
  });
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob" });
  return rt;
}

async function setup(
  fn: (rt: Rt) => Promise<void>,
  settings: Record<string, unknown> = {},
  more: Parameters<typeof started>[2] = {},
) {
  calls = 0;
  retried = 0;
  const rt = await started(await sqliteStore({ path: tempFile() }), settings, more);
  try {
    await fn(rt);
  } finally {
    await rt.close();
  }
}

/** A turn: its last message. */
async function ask(rt: Rt, agent = "lead") {
  const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
  await rt.call("member.set", { space, member: { kind: "agent", id: agent }, role: "editor" }, {
    actor: ana,
  }).catch(() => {});
  const { thread } = await rt.call<{ thread: string }>("chat.send", {
    in: space,
    text: agent === "lead" ? "hello" : `@${agent} hello`,
  }, { actor: ana });
  await rt.idle();
  return (await rt.query<Message[]>("message.history", { thread }, { actor: ana })).at(-1)!;
}

const stateOf = <T = Record<string, unknown>>(rt: Rt, actor = ana) =>
  rt.call<T & { ok: boolean; why?: string; balance: number }>("billing.state", {}, { actor });

test("a new org gets its trial, spends it, and is stopped in plain words, once, not failing", async () => {
  await setup(async (rt) => {
    assertEquals((await ask(rt)).text, "done");
    assertEquals((await ask(rt)).text, "done");
    assertEquals(calls, 2);
    const last = await ask(rt);
    assertEquals(calls, 2, "no call was made");
    assertEquals(
      last.text,
      "This org is out of credits. Its owners and admins can add more in [Billing](/org?tab=billing).",
    );
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "usage" })).length, 2);
    assertEquals(retried, 0, "saying no isn't tried again");
    const state = await stateOf(rt);
    assertEquals([state.ok, state.why, state.balance], [false, "credits", 0]);
  });
});

test("usage from before an org's billing began doesn't count", async () => {
  await setup(async (rt) => {
    await rt.call("test.use", {
      type: "llm",
      subject: "script/m",
      quantities: { input: 50_000_000 },
      at: "2026-01-01T00:00:00.000Z",
    });
    assertEquals((await ask(rt)).text, "done");
    assertEquals((await stateOf(rt)).balance, 1);
  });
});

test("at zero nothing that costs money starts, whatever it's for; a plan a person pays for goes on", async () => {
  await setup(async (rt) => {
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    const { thread } = await rt.call<{ thread: string }>(
      "chat.send",
      { in: space, text: "hi", to: [] },
      { actor: ana },
    );
    await stateOf(rt);
    await rt.call("test.priced", {
      type: "plugin",
      subject: "job",
      quantities: { calls: 1 },
      price: 2,
    });
    await rt.idle();
    for (const purpose of [undefined, "history", "memory", "transcription"]) {
      await assertRejects(
        () => rt.call("test.generate", purpose ? { purpose } : {}),
        Error,
        "out of credits",
      );
    }
    const ear = { model: "fake/ear", audio: btoa("abc"), type: "audio/webm" };
    for (
      const [action, input] of [
        ["embeddings.embed", { model: "hash/words", input: ["a"] }],
        ["transcription.transcribe", ear],
        ["image.generate", { model: "fake/pixel", prompt: "A cat" }],
        // It isn't charged for, and it costs all the same.
        ["llm.generate", { model: "script/free", messages: [{ role: "user", text: "hi" }] }],
      ] as const
    ) await assertRejects(() => rt.call(action, input), Error, "out of credits", action);
    assert((await ask(rt, "free")).text?.includes("out of credits"));
    assertEquals(calls, 0);
    // People go on: they read, and write, by hand.
    await rt.call("chat.send", { thread, text: "still here", to: [] }, { actor: ana });
    assertEquals(
      (await rt.query<Message[]>("message.history", { thread }, { actor: ana })).map((m) => m.text),
      ["hi", "still here"],
    );
    // Out of credits, an agent with a person's plan next in its list goes on with it.
    assertEquals((await ask(rt, "chain")).text, "done");
    assertEquals(calls, 1);
  });
});

test("what's finished at zero is recorded and owed, and the next credits pay it first", async () => {
  await setup(async (rt) => {
    const job = (price: number) =>
      rt.call("test.priced", { type: "plugin", subject: "job", quantities: { calls: 1 }, price });
    await stateOf(rt);
    await job(2);
    await rt.idle();
    assertEquals((await stateOf(rt)).ok, false);
    // Nobody's stopped from finishing what costs nothing to do.
    await job(5);
    await rt.idle();
    const owing = await stateOf<{ debt: number }>(rt);
    assertEquals([owing.balance, owing.debt], [-5, 5]);
    // Not enough to pay it: still stopped.
    await rt.call("billing.grant", { amount: 4, reason: "x" }, { actor: staff });
    assertEquals((await stateOf(rt)).balance, -1);
    await assertRejects(() => rt.call("test.generate", {}), Error, "out of credits");
    await rt.call("billing.apply", {
      payment: {
        channel: "stripe",
        ref: "cs_1",
        amount: 10,
        currency: "usd",
        purpose: "credits",
        credits: 10,
      },
    });
    const paid = await stateOf<{ debt: number }>(rt);
    assertEquals([paid.ok, paid.balance, paid.debt], [true, 9, 0]);
    await rt.call("test.generate", {});
  });
});

test("a gift gets it going again at once; only staff give, in person", async () => {
  await setup(async (rt) => {
    await ask(rt);
    await ask(rt);
    assert((await ask(rt)).text?.includes("out of credits"));
    const grant = { amount: 1, reason: "welcome" };
    await assertRejects(() => rt.call("billing.grant", grant, { actor: ana }), Error, "staff");
    await assertRejects(() =>
      rt.call("billing.grant", grant, { actor: { ...staff, key: "k" } as Actor })
    );
    await rt.call("billing.grant", grant, { actor: staff });
    assertEquals((await ask(rt)).text, "done");
    const [gift] = (await rt.call<{ kind: string; reason: string; by: string }[]>("test.all", {
      collection: "credit",
    })).filter((c) => c.kind === "gift");
    assertEquals([gift.reason, gift.by], ["welcome", "sam"]);
  });
});

test("the budget stops it first when it's lower; who runs the org changes it, others can't", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    await rt.call("billing.grant", { amount: 100, reason: "x" }, { actor: staff });
    await rt.call("billing.budget", { usd: 1 }, { actor: ana });
    assertEquals((await ask(rt)).text, "done");
    assertEquals(
      (await ask(rt)).text,
      "This org has reached its $1 budget for the month. Its owners and admins can raise it in [Billing](/org?tab=billing).",
    );
    assertEquals((await stateOf(rt)).why, "budget");
    await assertRejects(() => rt.call("billing.budget", { usd: 50 }, { actor: bob }));
    await rt.call("billing.budget", { usd: 50 }, { actor: ana });
    assertEquals((await ask(rt)).text, "done");
    await rt.call("billing.budget", { usd: null }, { actor: ana });
    assertEquals((await stateOf<{ month: { limit?: number } }>(rt)).month.limit, undefined);
  }, { budget: 50 });
});

test("a waived org isn't stopped by credits, still is by its budget, and owes nothing after", async () => {
  await setup(async (rt) => {
    await rt.call("billing.waive", { what: "usage", reason: "internal" }, { actor: staff });
    await assertRejects(() =>
      rt.call("billing.waive", { what: "usage", reason: "x" }, { actor: ana })
    );
    for (let i = 0; i < 4; i++) assertEquals((await ask(rt)).text, "done");
    // Its use is recorded all the same.
    assertEquals(
      (await rt.call<UsageRecord[]>("test.all", { collection: "usage" })).length,
      4,
    );
    assert((await ask(rt)).text?.includes("budget"), "the budget still holds");
    await rt.call("billing.budget", { usd: null }, { actor: ana });
    await rt.call("billing.waive", { what: "usage", lift: true }, { actor: staff });
    const state = await stateOf<{ waived: boolean; history: { kind: string; amount: number }[] }>(
      rt,
    );
    assertEquals(state.waived, false);
    // The trial is untouched: what it let through was given back.
    assertAlmostEquals(state.balance, 2);
    assertEquals(state.history.find((c) => c.kind === "waived")?.amount, 4);
  }, { budget: 4 });
});

test("people see whether work can go on; balances are for those who run the org", async () => {
  await setup(async (rt) => {
    const bobs = await stateOf(rt, bob);
    assertEquals(bobs, { on: true, runs: false, staff: false, ok: true } as never);
    const anas = await stateOf<{ runs: boolean; plan: { name: string }; plans?: unknown }>(rt);
    assertEquals([anas.runs, anas.plan.name, anas.balance, anas.plans], [
      true,
      "free",
      2,
      undefined,
    ]);
    assert((await stateOf<{ plans?: unknown }>(rt, staff)).plans, "staff see the plans to set");
    for (const action of ["billing.check", "billing.apply", "billing.settle"]) {
      await assertRejects(() => rt.call(action, {}, { actor: ana }), Error);
    }
  });
});

test("running low is said to who can act on it; being out, to everyone", async () => {
  await setup(async (rt) => {
    assertEquals(await rt.call("billing.notice", {}, { actor: ana }), null);
    // $2 of credits, $1.70 of it spent.
    await rt.call("test.use", {
      type: "llm",
      subject: "script/m",
      quantities: { input: 1_700_000 },
    });
    await rt.idle();
    const low = await rt.call<{ tone: string; why: string; left: number }>(
      "billing.notice",
      {},
      { actor: ana },
    );
    assertEquals([low.tone, low.why], ["low", "credits"]);
    assertAlmostEquals(low.left, 0.3);
    assertEquals(await rt.call("billing.notice", {}, { actor: bob }), null);
    await rt.call("test.use", {
      type: "llm",
      subject: "script/m",
      quantities: { input: 1_000_000 },
    });
    const out = await rt.call<{ tone: string; why: string; text: string }>(
      "billing.notice",
      {},
      { actor: bob },
    );
    assertEquals([out.tone, out.why], ["stop", "credits"]);
  });
});

test("seats: credits per seat each period, once however often it's checked, guests apart", async () => {
  await setup(async (rt) => {
    await rt.call("org.join", { person: "gus", role: "guest" });
    await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
    await assertRejects(() => rt.call("billing.setPlan", { name: "team" }, { actor: ana }));
    await assertRejects(() => rt.call("billing.setPlan", { name: "gone" }, { actor: staff }));
    for (let i = 0; i < 3; i++) await stateOf(rt);
    const state = await stateOf<{
      seats: number;
      plan: { terms: { title: string } };
      buckets: { kind: string; left: number; expires?: string }[];
    }>(rt);
    assertEquals(state.seats, 2);
    assertEquals(state.plan.terms.title, "Team");
    const plan = state.buckets.find((b) => b.kind === "plan")!;
    assertEquals(plan.left, 20);
    assert(plan.expires, "a period's credits lapse");
  });
});

test("a contract is a record: its own terms, seats and price list", async () => {
  await setup(
    async (rt) => {
      await rt.call("billing.setPlan", {
        name: "acme",
        terms: { title: "Acme", credits: { monthly: 100 }, prices: "acme" },
        seats: 40,
      }, { actor: staff });
      const state = await stateOf<{ seats: number; balance: number }>(rt);
      assertEquals([state.seats, state.balance], [40, 100]);
      await rt.call("test.use", {
        type: "llm",
        subject: "script/m",
        quantities: { input: 1_000_000 },
      });
      const [use] = await rt.call<UsageRecord[]>("test.all", { collection: "usage" });
      // A margin of 0.5 on this list: twice its cost.
      assertAlmostEquals(use.price!, 2);
      assertAlmostEquals((await stateOf(rt)).balance, 98);
    },
    {},
    { resources: { priceLists: { acme: { "*": { margin: 0.5 } } } } },
  );
});

test("work that's stopped is charged by the org's own price list, as any", async () => {
  const begun = Promise.withResolvers<void>();
  const slow = defineFeature({
    name: "slow",
    actions: {
      // Its provider says what it used as it's cut short.
      "slow.answer": defineAction({
        run: async (ctx) => {
          begun.resolve();
          await new Promise((heard) => ctx.signal.addEventListener("abort", heard, { once: true }));
          await use(ctx, { type: "llm", subject: "script/m", quantities: { input: 1_000_000 } });
          ctx.signal.throwIfAborted();
        },
      }),
    },
  });
  await setup(
    async (rt) => {
      const terms = { title: "Acme", credits: { monthly: 100 }, prices: "acme" };
      await rt.call("billing.setPlan", { name: "acme", terms }, { actor: staff });
      const call = assertRejects(() => rt.call("slow.answer", {}, { id: "slow" }), Error);
      await begun.promise;
      await rt.cancel({ call: "slow" });
      await call;
      const [used] = await rt.call<UsageRecord[]>("test.all", { collection: "usage" });
      assertEquals([used.cost, used.price], [1, 2]);
    },
    {},
    { features: [slow], resources: { priceLists: { acme: { "*": { margin: 0.5 } } } } },
  );
});

test("a payment lands once, however often it's told; a refund takes its credits back", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    const payment = {
      channel: "stripe",
      seller: "compass",
      ref: "cs_1",
      amount: 25,
      currency: "usd",
      fee: 1.03,
      purpose: "credits",
      credits: 25,
    };
    for (let i = 0; i < 3; i++) {
      await rt.call("billing.apply", { payment }, { id: "stripe:evt_1" });
    }
    // Told again under another id, it's still the one payment.
    await rt.call("billing.apply", { payment }, { id: "stripe:evt_2" });
    assertEquals((await stateOf(rt)).balance, 27);
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "payment" })).length, 1);
    await rt.call("billing.apply", {
      payment: { ...payment, ref: "re_1", amount: -25, purpose: "refund", credits: -25 },
    }, { id: "stripe:evt_3" });
    assertEquals((await stateOf(rt)).balance, 2);
    // By hand, the same; only staff.
    const hand = { ref: "inv-7", amount: 500, currency: "BRL", purpose: "contract", credits: 90 };
    await assertRejects(() => rt.call("billing.pay", hand, { actor: ana }));
    await rt.call("billing.pay", hand, { actor: staff });
    assertEquals((await stateOf(rt)).balance, 92);
  });
});

test("a gift code: claimed through the directory, once; only who runs the org redeems it", async () => {
  const claims: string[] = [];
  const directory = {
    claimCode: (code: string) => {
      if (code !== "GOOD") throw Object.assign(new Error("That code isn't valid."), { code: "x" });
      claims.push(code);
      return Promise.resolve({ id: "abc", amount: 7, note: "launch" });
    },
  };
  await setup(
    async (rt) => {
      await stateOf(rt);
      await assertRejects(() => rt.call("billing.redeem", { code: "GOOD" }, { actor: bob }));
      await assertRejects(
        () => rt.call("billing.redeem", { code: "BAD" }, { actor: ana }),
        Error,
        "isn't valid",
      );
      assertEquals(await rt.call("billing.redeem", { code: "GOOD" }, { actor: ana }), {
        amount: 7,
      });
      // A failed grant is retried: the same code, the same credit.
      await rt.call("billing.redeem", { code: "GOOD" }, { actor: ana });
      assertEquals((await stateOf(rt)).balance, 9);
      // The code is in no event.
      const kept = await rt.call<{ _id: string }[]>("test.all", { collection: "credit" });
      assert(kept.some((c) => c._id === "gift:abc"));
    },
    {},
    { resources: { directory } },
  );
});

test("two executors share one number: neither misses what the other spent", async () => {
  await setup(
    async (rt) => {
      await rt.call("billing.grant", { amount: 10, reason: "x" }, { actor: staff });
      await stateOf(rt);
      await Promise.all(
        Array.from(
          { length: 8 },
          () =>
            rt.call("test.use", {
              type: "llm",
              subject: "script/m",
              quantities: { input: 1_000_000 },
            }),
        ),
      );
      await rt.idle();
      assertAlmostEquals((await rt.call<Left>("test.left")).credits, 4);
      assertAlmostEquals((await stateOf(rt)).balance, 4);
    },
    {},
    { executors: 2 },
  );
});

test("what memory says is left is what's kept says: failures, corrections, own keys, many at once", async () => {
  const store = await sqliteStore({ path: tempFile() });
  await agrees(store);
});

/** Checks what memory says is left against what's kept, after each kind of use. */
async function agrees(store: Store) {
  const rt = await started(store, { budget: 50, uncharged: { limit: 30, per: "month" } }, {
    executors: 2,
  });
  const same = async (credits: number, what: string, uncharged = 0) => {
    await rt.idle();
    const memory = (await rt.call<Left>("test.left"))!;
    const kept = await stateOf<{ month: { spent: number }; uncharged: { cost: number } }>(
      rt,
      staff,
    );
    assertAlmostEquals(memory.credits, credits, 1e-9, what);
    assertAlmostEquals(kept.balance, credits, 1e-9, what);
    assertAlmostEquals(memory.budget, 50 - kept.month.spent, 1e-9, what);
    assertAlmostEquals(memory.uncharged, 30 - uncharged, 1e-9, what);
    assertAlmostEquals(kept.uncharged.cost, uncharged, 1e-9, what);
  };
  const llm = (input: number, more: Record<string, unknown> = {}) => ({
    type: "llm",
    subject: "script/m",
    quantities: { input },
    ...more,
  });
  try {
    await rt.call("billing.grant", { amount: 18, reason: "x" }, { actor: staff });
    assertEquals(await rt.call("test.left"), null, "a grant: to be worked out again");
    assertEquals(await rt.call("billing.check", {}), { ok: true });
    await same(20, "nothing used");
    await rt.call("test.use", llm(1_000_000));
    await same(19, "a use");
    await assertRejects(() => rt.call("test.fails", llm(2_000_000)), Error, "no");
    await same(17, "a call that failed used it all the same");
    await rt.call("test.use", llm(0, { failed: true }));
    await rt.call("test.use", llm(5_000_000, { subject: "plan/m" }));
    await same(17, "failed with nothing known, and what a person's own plan paid for");
    await Promise.all(Array.from({ length: 40 }, () => rt.call("test.use", llm(100_000))));
    await same(13, "many at once");
    // Given back, then charged less than it was: the difference, once each.
    const uses = await rt.call<UsageRecord[]>("test.all", { collection: "usage" });
    const entry = uses.find((u) => u.price === 2)!._id;
    await rt.call("usage.correct", { entry }, { actor: staff });
    await rt.call("usage.correct", { entry }, { actor: staff });
    await same(15, "a refund");
    await rt.call("test.use", llm(4_000_000, { subject: "script/free" }));
    await assertRejects(() => rt.call("test.fails", llm(500_000, { subject: "script/free" })));
    await same(15, "what nobody was charged for, a failure's too", 4.5);
    assert(await rt.call<Left>("test.left"), "it was taken off as it came, not worked out again");
  } finally {
    await rt.close();
  }
}

test("what starts at the same moment sees the balance before; what starts after them doesn't", async () => {
  await setup(async (rt) => {
    assertEquals((await ask(rt)).text, "done");
    // $1 left: each of these was let through before any had used it.
    const go = Promise.withResolvers<void>();
    hold = go.promise;
    const together = Promise.all(Array.from({ length: 3 }, () => rt.call("test.generate", {})));
    while (calls < 4) await new Promise((resolve) => setTimeout(resolve, 5));
    hold = undefined;
    go.resolve();
    await together;
    await rt.idle();
    assertAlmostEquals((await rt.call<Left>("test.left")).credits, -2);
    await assertRejects(() => rt.call("test.generate", {}), Error, "out of credits");
  });
});

/** A limit of $2 a month on what nobody is charged for, and plenty of credits. */
const LIMITED = {
  uncharged: { limit: 2, per: "month" },
  plans: { free: { title: "Free", credits: { once: 100 } } },
};

type Shown = { uncharged?: { share: number; cost?: number; limit?: number } };

test("what nobody is charged for stops at its own limit, and what's charged for goes on", async () => {
  await setup(async (rt) => {
    const seen = async (actor: Actor) => (await stateOf<Shown>(rt, actor)).uncharged;
    assertEquals(await seen(ana), { share: 0 });
    assertEquals((await ask(rt, "free")).text, "done");
    // A use that's charged for counts for nothing here, nor does what costs nothing.
    assertEquals((await ask(rt)).text, "done");
    await rt.call("test.priced", {
      type: "llm",
      subject: "x/own",
      quantities: { input: 9 },
      tags: { paid: "own-key" },
      cost: 0,
      price: 0,
    });
    await rt.idle();
    // Who runs the org sees how much of it is used; only staff, what it cost.
    assertEquals(await seen(ana), { share: 0.5 });
    assertEquals(await seen(staff), { share: 0.5, cost: 1, limit: 2 });
    assertEquals(await seen(bob), undefined);
    assertEquals((await ask(rt, "free")).text, "done");
    const before = calls;
    const stopped = (await ask(rt, "free")).text!;
    assertEquals(calls, before, "no call was made");
    assert(
      /^This org has reached this month's limit on work it isn't charged for\. It starts over on \w+ 1\. Agents that use credits keep working\.$/
        .test(stopped),
      stopped,
    );
    assertEquals(await seen(ana), { share: 1 });
    // The org isn't stopped: nothing over the composer, and what's charged for goes on.
    assertEquals(await rt.call("billing.notice", {}, { actor: ana }), null);
    assertEquals((await stateOf(rt)).ok, true);
    assertEquals((await ask(rt)).text, "done");
    assertEquals(await rt.call("billing.check", {}), { ok: true }, "a computer's wake, say");
    assertEquals(retried, 0);
  }, LIMITED);
});

test("the limit goes by price rules: which agents' work isn't charged for", async () => {
  // A stand-in for a plugin's prices: "chain" works at no charge, on any model.
  const rules = defineFeature({
    name: "rules",
    actions: {
      "test.rule": defineAction({
        input: { type: "object" },
        run: async (ctx, rule) =>
          void await ctx.as(grant("plugins")).db.collection("priceRule").insertOne(rule),
      }),
    },
  });
  await setup(
    async (rt) => {
      await stateOf(rt);
      await rt.call("test.rule", {
        _id: "reviews@s1/ai",
        plugin: "reviews",
        install: "reviews@s1",
        installedAt: "2026-10-01T00:00:00.000Z",
        order: 0,
        use: { "tags.agent": { $in: ["reader"] } },
        price: 0,
      });
      const check = (agent: string, type = "llm") =>
        rt.call<{ ok: boolean; why?: string }>("billing.check", {
          type,
          subject: "script/m",
          tags: { agent },
        });
      await rt.call("test.priced", {
        type: "llm",
        subject: "script/m",
        quantities: { input: 1 },
        tags: { agent: "reader" },
        cost: 1.5,
        price: 0,
      });
      await rt.idle();
      assertEquals((await check("reader")).ok, true, "$0.50 of it left");
      await rt.call("test.priced", {
        type: "search",
        subject: "engine",
        quantities: { queries: 1 },
        tags: { agent: "reader" },
        cost: 0.5,
        price: 0,
      });
      await rt.idle();
      assertEquals((await check("reader")).why, "uncharged");
      assertEquals((await check("reader", "search")).why, "uncharged");
      assertEquals(await check("lead"), { ok: true });
      // Out of credits is out of credits, for either.
      await rt.call("test.priced", { type: "x", subject: "y", quantities: { n: 1 }, price: 100 });
      await rt.idle();
      assertEquals([(await check("reader")).why, (await check("lead")).why], [
        "credits",
        "credits",
      ]);
    },
    LIMITED,
    { features: [rules] },
  );
});

test("a plugin's charge counts though nobody had asked yet what the org can spend", async () => {
  const rules = defineFeature({
    name: "rules",
    actions: {
      "test.rule": defineAction({
        input: { type: "object" },
        run: async (ctx, rule) =>
          void await ctx.as(grant("plugins")).db.collection("priceRule").insertOne(rule),
      }),
      "test.finish": defineAction({ run: () => ({}) }),
    },
  });
  await setup(
    async (rt) => {
      await rt.call("test.rule", {
        _id: "reviews@s1/finished",
        plugin: "reviews",
        install: "reviews@s1",
        installedAt: "2026-10-01T00:00:00.000Z",
        order: 0,
        on: "action.completed",
        where: { action: "test.finish" },
        price: 0.5,
      });
      for (let i = 0; i < 2; i++) {
        await rt.call("test.finish", {});
        await rt.idle();
      }
      assertEquals((await stateOf(rt)).balance, 1);
      assertEquals((await stateOf(rt)).balance, 1);
    },
    {},
    { features: [rules] },
  );
});

test("with no limit set, what nobody is charged for has none; before billing began, it doesn't count", async () => {
  const old = {
    type: "llm",
    subject: "script/free",
    quantities: { input: 50_000_000 },
    at: new Date(Date.now() - 1_000).toISOString(),
  };
  await setup(async (rt) => {
    await rt.call("test.use", old);
    assertEquals((await ask(rt, "free")).text, "done");
    assertEquals((await stateOf<Shown>(rt, staff)).uncharged?.cost, 1);
  }, LIMITED);
  await setup(async (rt) => {
    await stateOf(rt);
    await rt.call("test.use", { ...old, at: undefined });
    assertEquals((await ask(rt, "free")).text, "done");
    assertEquals((await stateOf<Shown>(rt, staff)).uncharged, undefined);
  });
});

/** A store that says how many times something was added up in it. */
async function adding() {
  const store = await sqliteStore({ path: tempFile() });
  const added = { times: 0 };
  const counting = new Proxy(store, {
    get: (target, key) => {
      if (key === "aggregate") added.times++;
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { store: counting, added };
}

const million = { type: "llm", subject: "script/m", quantities: { input: 1_000_000 } };

test("what was used is added up once: what's used after comes off what's left", async () => {
  const { store, added } = await adding();
  const rt = await started(store);
  try {
    await rt.call("billing.grant", { amount: 6, reason: "x" }, { actor: staff });
    assertEquals(await rt.call("billing.check", {}), { ok: true });
    await rt.idle();
    const once = added.times;
    assert(once > 0);
    for (let i = 0; i < 7; i++) {
      await rt.call("test.use", million);
      await rt.idle();
      assertEquals(await rt.call("billing.check", {}), { ok: true });
    }
    assertEquals(added.times, once);
    // With nothing left, it's worked out before anyone's stopped; then many ask, and it isn't
    // added up again while nothing more is used.
    await rt.call("test.use", million);
    await rt.idle();
    const ask = () => rt.call<{ ok: boolean }>("billing.check", {});
    assertEquals((await ask()).ok, false);
    const stopped = added.times;
    const asked = await Promise.all(Array.from({ length: 30 }, ask));
    assertEquals(asked.filter((a) => a.ok).length, 0);
    assertEquals(added.times, stopped);
  } finally {
    await rt.close();
  }
});

test("a date that changes what's left has it worked out again then: whichever comes first", async () => {
  await setup(async (rt) => {
    const day = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const midnight = (day: string) => `${day}T00:00:00.000Z`;
    const month = monthOf(new Date().toISOString()).end;
    const until = async () => {
      assertEquals(await rt.call("billing.check", {}), { ok: true });
      return (await rt.call<Left>("test.left")).until;
    };
    const first = (...dates: string[]) => dates.sort()[0];
    assertEquals(await until(), midnight(month), "the month's end");
    // The plan's next period: from the day it began.
    await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
    const { anchor } = (await rt.call<{ anchor: string }[]>("test.all", {
      collection: "billingPlan",
    }))[0];
    const period = periodOf(anchor, new Date().toISOString()).end;
    assertEquals(await until(), midnight(first(month, period)), "the period's end");
    // Credits that lapse tomorrow, or as the month ends.
    await rt.call("billing.grant", { amount: 5, reason: "x", expires: day(1) }, { actor: staff });
    assertEquals(await until(), midnight(first(month, period, day(1))), "credits that lapse");
    // A waiver that ends before any of them.
    const ends = new Date(Date.now() + 1_500).toISOString();
    await rt.call("billing.waive", { what: "usage", until: ends, reason: "x" }, { actor: staff });
    assertEquals(await until(), first(ends, midnight(month)), "a waiver's end");
    await rt.call("test.use", million);
    await rt.idle();
    // Once it has ended, the next check says so.
    const waived = (await rt.call<Left>("test.left")).credits;
    await new Promise((resolve) => setTimeout(resolve, 1_600));
    assert(await until() > ends);
    assert((await rt.call<Left>("test.left")).credits < waived);
    // And once the date it says has come, whatever it was.
    await rt.call("test.due", {});
    assert(await until() > ends);
  });
});

test("a charge that can't be taken off, however often it's tried, isn't left out", async () => {
  const charged = credits.processors!["billing.charged"];
  let broken = false;
  let tried = 0;
  await setup(
    async (rt) => {
      await rt.call("billing.grant", { amount: 10, reason: "x" }, { actor: staff });
      assertEquals(await rt.call("billing.check", {}), { ok: true });
      broken = true;
      await rt.call("test.use", million);
      await rt.idle();
      assertEquals(tried, 3);
      // Not with its credit still there: worked out again.
      assertEquals(await rt.call("test.left"), null);
      assertEquals(await rt.call("billing.check", {}), { ok: true });
      assertAlmostEquals((await rt.call<Left>("test.left")).credits, 11);
      // One that goes through when it's tried again comes off once.
      tried = 1;
      await rt.call("test.use", million);
      await rt.idle();
      assertAlmostEquals((await rt.call<Left>("test.left")).credits, 10);
      assertAlmostEquals((await stateOf(rt)).balance, 10);
    },
    {},
    {
      credits: {
        ...credits,
        processors: {
          ...credits.processors,
          "billing.charged": {
            ...charged,
            run: (ctx, event) => {
              if (broken && ++tried < 4) {
                if (tried === 3) broken = false;
                throw new Error("no");
              }
              return charged.run(ctx, event);
            },
          },
        },
      },
    },
  );
});

test("a restart loses nothing: the number comes back from what's kept", async () => {
  const path = tempFile();
  const first = await started(await sqliteStore({ path }));
  await ask(first);
  await ask(first);
  await first.close();
  const second = await started(await sqliteStore({ path }));
  try {
    assert((await ask(second)).text?.includes("out of credits"));
    assertEquals(
      await second.call("test.all", { collection: "billingRoom" }).then((r) => {
        return (r as unknown[]).length;
      }),
      1,
    );
  } finally {
    await second.close();
  }
});

test("a read can't write: it says yes without a number, and what the number says with one", async () => {
  await setup(async (rt) => {
    assertEquals(await rt.call("billing.may", {}), { ok: true });
    await ask(rt);
    await ask(rt);
    await rt.call("billing.check", {});
    assertEquals((await rt.call<{ ok: boolean }>("billing.may", {})).ok, false);
  });
});

test("with limits off, nothing starts, nobody's stopped, and only staff see anything", async () => {
  await setup(async (rt) => {
    for (let i = 0; i < 4; i++) assertEquals((await ask(rt)).text, "done");
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "credit" })).length, 0);
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "billingPlan" })).length, 0);
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "billingRoom" })).length, 0);
    assertEquals(await rt.call("billing.notice", {}, { actor: ana }), null);
    assertEquals(await stateOf(rt), { on: false, runs: true, staff: false } as never);
    // Staff can prepare an org before limits go on, and its use from then on is given back.
    await rt.call("billing.waive", { what: "usage", reason: "internal" }, { actor: staff });
    const seen = await stateOf<{ on: boolean; waived: boolean }>(rt, staff);
    assertEquals([seen.on, seen.waived], [false, true]);
  }, { enforce: false });
});

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");

test({
  name: "on PostgreSQL too: a plan, its waivers lifted, and what's left",
  ignore: !POSTGRES,
  fn: async () => {
    const pool = await postgresPool({ url: POSTGRES! });
    const schema = `credits_${crypto.randomUUID().slice(0, 8)}`;
    await agrees(await postgresStore({ pool, schema, tenant: "agrees" }));
    calls = 0;
    const rt = await started(await postgresStore({ pool, schema, tenant: "org" }), {}, {
      executors: 2,
    });
    try {
      assertEquals((await ask(rt)).text, "done");
      await rt.call("billing.waive", { what: "seats", reason: "friend", people: ["bob"] }, {
        actor: staff,
      });
      await rt.call("billing.waive", { what: "usage", reason: "internal" }, { actor: staff });
      const waived = await stateOf<{ plan: { waived: { seats: { people: string[] } } } }>(rt);
      assertEquals(waived.plan.waived.seats.people, ["bob"]);
      assertEquals((await ask(rt)).text, "done");
      await rt.call("billing.waive", { what: "usage", lift: true }, { actor: staff });
      await rt.call("billing.waive", { what: "seats", lift: true }, { actor: staff });
      const lifted = await stateOf<{ plan: { waived?: { usage?: unknown; seats?: unknown } } }>(rt);
      assertEquals([lifted.plan.waived?.usage, lifted.plan.waived?.seats], [undefined, undefined]);
      // $2, less the one call before the waiver; the one during it was given back.
      assertAlmostEquals(lifted.balance, 1);
      await rt.call("billing.setPlan", { name: "team", seats: 3 }, { actor: staff });
      await rt.call("billing.setPlan", { name: "team", seats: null }, { actor: staff });
      assertEquals((await stateOf<{ seats: number }>(rt)).seats, 2);
      await rt.call("billing.budget", { usd: null }, { actor: ana });
      assertEquals((await stateOf<{ month: { limit?: number } }>(rt)).month.limit, undefined);
    } finally {
      await rt.close();
      await pool.close();
    }
  },
});

test("what a payment kept and who entered it are for staff; who runs the org sees what it came to", async () => {
  await setup(async (rt) => {
    await rt.call("billing.pay", {
      ref: "inv-1",
      amount: 100,
      currency: "usd",
      fee: 3.2,
      rate: 1,
      purpose: "credits",
      credits: 100,
    }, { actor: staff });
    const anas = await stateOf<{ payments: Record<string, unknown>[]; history: { by?: string }[] }>(
      rt,
    );
    assertEquals(
      [anas.payments[0].amount, anas.payments[0].fee, anas.payments[0].rate, anas.payments[0].by],
      [100, undefined, undefined, undefined],
    );
    assert(anas.history.every((c) => c.by === undefined));
    const sams = await stateOf<{ payments: Record<string, unknown>[] }>(rt, staff);
    assertEquals([sams.payments[0].fee, sams.payments[0].by], [3.2, "sam"]);
  });
});

test("it says which it's running low on; seats waived aren't billed", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    await rt.call("billing.budget", { usd: 10 }, { actor: ana });
    await rt.call("billing.grant", { amount: 100, reason: "x" }, { actor: staff });
    await rt.call("test.use", {
      type: "llm",
      subject: "script/m",
      quantities: { input: 9_000_000 },
    });
    const near = await stateOf<{ low: boolean; lowOn?: string }>(rt);
    assertEquals([near.low, near.lowOn], [true, "budget"]);
    await rt.call("billing.waive", { what: "seats", reason: "friend", people: ["bob"] }, {
      actor: staff,
    });
    const seats = await stateOf<{ seats: number; billedSeats: number }>(rt);
    assertEquals([seats.seats, seats.billedSeats], [2, 1]);
  });
});

test("a trial is one a person: a team's org starts without it", async () => {
  await setup(
    async (rt) => {
      const state = await stateOf<{ plan: { terms: { credits?: { once?: number } } } }>(rt);
      assertEquals([state.balance, state.plan.terms.credits?.once], [0, undefined]);
      assert((await ask(rt)).text?.includes("out of credits"));
      // Nor does it gain one by going back to Free, however it got there.
      await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
      await rt.call("billing.setPlan", { name: "free" }, { actor: staff });
      await stateOf(rt);
      assertEquals(
        (await rt.call<{ _id: string }[]>("test.all", { collection: "credit" }))
          .some((c) => c._id === "trial"),
        false,
      );
    },
    {},
    { resources: { org: { id: "o-team", name: "Team", kind: "team" } } },
  );
  await setup(
    async (rt) => {
      assertEquals((await stateOf(rt)).balance, 2);
    },
    {},
    { resources: { org: { id: "p-1", name: "Personal", kind: "personal" } } },
  );
});

test("a waiver gives back what the balance lost: all it let through, and nothing more", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await rt.call("billing.grant", { amount: 100, reason: "x", expires: tomorrow }, {
      actor: staff,
    });
    await rt.call("billing.waive", { what: "usage", reason: "internal" }, { actor: staff });
    await rt.call("test.use", {
      type: "llm",
      subject: "script/m",
      quantities: { input: 50_000_000 },
    });
    await rt.call("billing.waive", { what: "usage", lift: true }, { actor: staff });
    const state = await stateOf<{ history: { kind: string; amount: number }[] }>(rt);
    assertEquals(state.history.find((c) => c.kind === "waived")?.amount, 50);
    assertAlmostEquals(state.balance, 102);
  });
  // Credits that had lapsed while it was waived aren't given back for good.
  const history = [{
    _id: "p",
    kind: "plan",
    amount: 100,
    at: "2026-10-01T00:00:00Z",
    expires: "2026-11-01",
  }];
  const spent = { "2026-10-15": 100 };
  const today = "2026-11-02";
  const lost = walk(history, {}, today).balance - walk(history, spent, today).balance;
  assertEquals(lost, 0, "they'd have lapsed anyway");
});

test("a refund comes out of what the money bought, not of credits about to lapse", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    const until = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await rt.call("billing.grant", { amount: 100, reason: "lapses", expires: until }, {
      actor: staff,
    });
    const payment = { channel: "stripe", amount: 100, currency: "usd" };
    await rt.call("billing.apply", {
      payment: { ...payment, ref: "cs_1", purpose: "credits", credits: 100 },
    });
    await rt.call("billing.apply", {
      payment: { ...payment, ref: "re_1", amount: -100, purpose: "refund", credits: -100 },
    });
    const state = await stateOf<{ buckets: { kind: string; left: number; expires?: string }[] }>(
      rt,
    );
    assertEquals(
      state.buckets.find((b) => b.kind === "purchase"),
      undefined,
      "nothing bought left",
    );
    assertEquals(state.buckets.find((b) => b.expires)?.left, 100);
  });
});

test("what it used while limits were off doesn't count when they come on; what it was given does", async () => {
  const path = tempFile();
  const off = await started(await sqliteStore({ path }), { enforce: false });
  await off.call("billing.grant", { amount: 100, reason: "ready" }, { actor: staff });
  await off.call("test.use", {
    type: "llm",
    subject: "script/m",
    quantities: { input: 300_000_000 },
  });
  await off.close();
  const on = await started(await sqliteStore({ path }));
  try {
    assertAlmostEquals((await stateOf(on)).balance, 102);
  } finally {
    await on.close();
  }
});

test("seats: a waiver that's ended no longer applies; one naming nobody is every seat", async () => {
  await setup(async (rt) => {
    await stateOf(rt);
    const billed = async () => (await stateOf<{ billedSeats: number }>(rt)).billedSeats;
    assertEquals(await billed(), 2);
    await rt.call("billing.waive", { what: "seats", reason: "x", people: ["bob"] }, {
      actor: staff,
    });
    assertEquals(await billed(), 1);
    await rt.call("billing.waive", { what: "seats", lift: true }, { actor: staff });
    await rt.call("billing.waive", { what: "seats", reason: "all" }, { actor: staff });
    assertEquals(await billed(), 0);
    await rt.call("billing.waive", { what: "seats", lift: true }, { actor: staff });
    await rt.call("billing.waive", {
      what: "seats",
      reason: "soon",
      people: ["bob"],
      // Long enough that a slow machine reads it before it ends (40 ms wasn't, on Windows CI).
      until: new Date(Date.now() + 1000).toISOString(),
    }, { actor: staff });
    assertEquals(await billed(), 1);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assertEquals(await billed(), 2);
  });
});

test("a contract after a subscription: what the subscription said no longer applies", async () => {
  await setup(async (rt) => {
    await rt.call("billing.apply", {
      plan: { name: "team", channel: "stripe", subscription: "sub_1", status: "canceled" },
    });
    await rt.call("billing.setPlan", {
      name: "acme",
      terms: { title: "Acme", credits: { monthly: 100 } },
    }, { actor: staff });
    const state = await stateOf<{ plan: { status?: string; subscription?: string } }>(rt);
    assertEquals([state.plan.status, state.plan.subscription], [undefined, undefined]);
    assertAlmostEquals(state.balance, 100);
  });
});

test("why a credit was given and who waived what are for staff", async () => {
  await setup(async (rt) => {
    await rt.call("billing.grant", { amount: 5, reason: "goodwill, ticket 44" }, { actor: staff });
    await rt.call("billing.waive", { what: "usage", reason: "friend of sam" }, { actor: staff });
    const shown = JSON.stringify(await stateOf(rt));
    assert(
      !shown.includes("ticket 44") && !shown.includes("friend of sam") && !shown.includes("sam"),
    );
    const staffs = JSON.stringify(await stateOf(rt, staff));
    assert(staffs.includes("ticket 44") && staffs.includes("friend of sam"));
  });
});

test("going live: what a test mode gave stops counting", async () => {
  const path = tempFile();
  const test1 = await started(await sqliteStore({ path }));
  await test1.call("billing.apply", {
    payment: {
      channel: "stripe",
      ref: "cs_t",
      amount: 1000,
      currency: "usd",
      purpose: "credits",
      credits: 1000,
      sandbox: true,
    },
  });
  await test1.close();
  const live = await started(await sqliteStore({ path }), { live: true });
  try {
    assertEquals((await stateOf(live)).balance, 2);
  } finally {
    await live.close();
  }
});

test("a team's budget starts by its seats, so it isn't stopped with credits left", async () => {
  await setup(async (rt) => {
    await rt.call("billing.setPlan", {
      name: "big",
      terms: { title: "Big", credits: { perSeat: 10 }, budget: { perSeat: 50 } },
    }, { actor: staff });
    assertEquals((await stateOf<{ month: { limit: number } }>(rt)).month.limit, 100);
    await rt.call("billing.budget", { usd: 70 }, { actor: ana });
    assertEquals((await stateOf<{ month: { limit: number } }>(rt)).month.limit, 70);
  }, { budget: 50 });
});

test("a plan's credits can all be used: its budget is its own, flat, for its seats, or both", async () => {
  const plans = {
    // Twice what it adds: a month can hold the end of one period and the start of the next.
    jobs: { title: "Jobs", credits: { monthly: 50 }, budget: { monthly: 100 } },
    both: { title: "Both", credits: { perSeat: 10 }, budget: { monthly: 5, perSeat: 10 } },
  };
  await setup(async (rt) => {
    const job = async () => {
      // As anything that costs money asks, before it does; then its price is recorded.
      const said = await rt.call<{ ok: boolean; why?: string }>("billing.check", {});
      const use = { type: "plugin", subject: "job", quantities: { calls: 1 }, price: 5 };
      await rt.call("test.priced", use);
      await rt.idle();
      return said;
    };
    const month = async () =>
      (await stateOf<{ month: { spent: number; limit: number } }>(rt)).month;
    assertEquals((await month()).limit, 100, "not the app's $20");
    for (let n = 0; n < 10; n++) assertEquals(await job(), { ok: true }, `job ${n + 1}`);
    assertEquals((await stateOf(rt)).balance, 0);
    const over = await job();
    assertEquals([over.ok, over.why], [false, "credits"]);
    assertEquals((await stateOf(rt)).balance, -5, "done all the same, so owed");
    // The next period's come within the same month: what's owed first, then the rest is theirs.
    const [start, expires] = [1, 28].map((days) =>
      new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
    );
    await rt.call("billing.apply", { period: { plan: "jobs", start, expires, seats: 1 } });
    assertEquals((await stateOf(rt)).balance, 45);
    for (let n = 0; n < 9; n++) assertEquals(await job(), { ok: true }, `job ${n + 12}`);
    assertEquals([(await month()).spent, (await job()).ok], [100, false]);
    await rt.call("billing.setPlan", { name: "both" }, { actor: staff });
    assertEquals((await month()).limit, 25, "$5, and $10 for each of its two seats");
  }, { plans, start: "jobs", budget: 20 });
});

/** Plans for each kind of org, and one for any, each naming the model tier its agents use. */
const KINDS = {
  plans: {
    free: { title: "Free", credits: { once: 2 }, models: "everyday" },
    personal: {
      title: "Personal",
      seat: { price: 10, currency: "usd" },
      credits: { perSeat: 10 },
      for: "personal",
      models: "everyday",
    },
    team: {
      title: "Team",
      seat: { price: 20, currency: "usd" },
      credits: { perSeat: 20 },
      for: "team",
      models: "advanced",
    },
    pro: { title: "Pro", seat: { price: 50, currency: "usd" } },
  },
};

const personalOrg = { resources: { org: { id: "p-1", name: "Ana", kind: "personal" } } };
const teamOrg = { resources: { org: { id: "o-1", name: "Acme", kind: "team" } } };

test("a plan for team orgs isn't a personal org's, nor the other way round, whoever moves it", async () => {
  await setup(
    async (rt) => {
      await assertRejects(
        () => rt.call("billing.setPlan", { name: "team" }, { actor: staff }),
        Error,
        "Team is for team orgs, and this is a personal one",
      );
      await rt.call("billing.setPlan", { name: "personal" }, { actor: staff });
      await rt.call("billing.setPlan", { name: "pro" }, { actor: staff });
      // News of what it's on already isn't a move.
      await rt.call("billing.setPlan", { name: "pro" }, { actor: staff });
    },
    KINDS,
    personalOrg,
  );
  await setup(
    async (rt) => {
      await assertRejects(
        () => rt.call("billing.apply", { plan: { name: "personal" } }),
        Error,
        "Personal is for personal orgs, and this one is a team's",
      );
      await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
    },
    KINDS,
    teamOrg,
  );
  // An app that serves one org has no kind of org to keep to.
  await setup(async (rt) => {
    await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
  }, KINDS);
});

test("plan offers follow the org's kind: its own first, a team's said apart to a person", async () => {
  type Offers = { pay: { plans: { name: string }[]; elsewhere?: { name: string }[] } };
  const pay = { pay: { checkout: "test.none", portal: "test.none" } };
  await setup(
    async (rt) => {
      const { pay } = await stateOf<Offers>(rt);
      assertEquals(pay.plans.map((p) => p.name), ["personal", "pro"]);
      assertEquals(pay.elsewhere?.map((p) => p.name), ["team"]);
    },
    { ...KINDS, ...pay },
    personalOrg,
  );
  await setup(
    async (rt) => {
      const { pay } = await stateOf<Offers>(rt);
      assertEquals(pay.plans.map((p) => p.name), ["team", "pro"]);
      assertEquals(pay.elsewhere?.map((p) => p.name), ["personal"]);
    },
    { ...KINDS, ...pay },
    teamOrg,
  );
});

test("the model tier an org's plan gives: its terms', as the app's plan says before they named one", async () => {
  await setup(
    async (rt) => {
      // Before it has a plan: the one it would start on.
      assertEquals(await rt.call("billing.tier", {}), "everyday");
      await rt.call("billing.setPlan", { name: "team" }, { actor: staff });
      assertEquals(await rt.call("billing.tier", {}), "advanced");
      await rt.call("billing.setPlan", {
        name: "acme",
        terms: { title: "Acme", models: "frontier" },
      }, { actor: staff });
      assertEquals(await rt.call("billing.tier", {}), "frontier");
      // Terms kept from before plans named a tier: what the app's plan of that name says.
      await rt.call("billing.setPlan", { name: "team", terms: { title: "Team" } }, {
        actor: staff,
      });
      assertEquals(await rt.call("billing.tier", {}), "advanced");
      await rt.call("billing.setPlan", { name: "pro" }, { actor: staff });
      assertEquals(await rt.call("billing.tier", {}), null);
    },
    KINDS,
    teamOrg,
  );
});

test("what a plan gives in credits: a trial's once, a plan's a month, per seat; a team on Free none", async () => {
  await setup(
    async (rt) => {
      assertEquals(await rt.call("billing.credits", {}), {
        plan: "free",
        title: "Free",
        amount: 2,
        every: "once",
      });
      await rt.call("billing.setPlan", { name: "personal" }, { actor: staff });
      assertEquals(await rt.call("billing.credits", {}), {
        plan: "personal",
        title: "Personal",
        amount: 10,
        every: "month",
        perSeat: true,
      });
    },
    KINDS,
    personalOrg,
  );
  await setup(
    async (rt) => {
      // A team's Free gives no trial.
      assertEquals(await rt.call("billing.credits", {}), {
        plan: "free",
        title: "Free",
        amount: 0,
        every: "once",
      });
    },
    KINDS,
    teamOrg,
  );
});
