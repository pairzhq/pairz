/**
 * The calls of releases before rc.106 (`chat.upgradeCalls`), as those
 * releases wrote them, upgraded as the deploy starts, before anything runs:
 * an open await call becomes its step's `awaits`, and a reply after the
 * deploy resumes its run, as does one that was there already; an open
 * notify call of a run that answered still wakes its agent at home; a park
 * whose replies were all in resumes its run, and a notify call whose last
 * reply came wakes its agent, if `chat.call` never did; nothing goes back to
 * a stopped run, nor waits on a run that answered. Every call goes; a job's
 * is computers' to take. A dry run writes nothing, and running it again
 * changes nothing.
 */
import { assert, assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { deliver } from "../lib/delivery.ts";
import { tempDir, tempFile, test } from "../../../testing/mod.ts";

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

const echo: LlmAdapter = {
  async *generate({ connection }) {
    yield { type: "text", text: `${connection.model} goes on` };
  },
};

/** The agents, from the deploy on: what rc.105 left was delivered long before. */
const cast = defineFeature({
  name: "cast",
  resources: {
    provider: { e: { adapter: "e" } },
    agents: {
      lead: { instructions: "Lead.", model: "e/lead", tools: ["send_message"] },
      helper: { instructions: "Help.", model: "e/helper" },
    },
  },
  adapters: { llm: { e: echo } },
});

const seed = defineFeature({
  name: "seed",
  actions: {
    // What rc.105 left, written as it wrote it: by trusted code.
    "test.seed": defineAction({
      input: { type: "object" },
      run: (
        ctx,
        input: { messages: Record<string, unknown>[]; calls: Record<string, unknown>[] },
      ) =>
        ctx.as().transaction(async (tx) => {
          await tx.db.collection("message").insertMany(input.messages);
          await tx.db.collection("call").insertMany(input.calls);
        }),
    }),
    // A reply, written as a message writer writes one: with what it does to agents, in its commit.
    "test.write": defineAction({
      input: { type: "object" },
      run: (ctx, input: { doc: Message }) =>
        deliver(ctx.as(), input.doc, (tx) => tx.db.collection("message").insertOne(input.doc)),
    }),
    // A run's delivery, as its turn was taking it when the release before stopped.
    "test.turn": defineAction({
      input: { type: "object" },
      run: (ctx, input: { id: string; thread: string; trigger: string }) =>
        ctx.as().emit("turn.requested", {
          thread: input.thread,
          agent: "lead",
          trigger: input.trigger,
          hops: 0,
        }, { id: input.id }),
    }),
    // A wake rc.105 emitted already, by its id: what it was matters not, it's on the record.
    "test.woke": defineAction({
      input: { type: "object" },
      run: (ctx, input: { id: string }) =>
        ctx.as().emit("test.woke", { reply: "r2" }, { id: input.id }),
    }),
  },
  events: { "test.woke": { schema: { type: "object" } } },
});

/** Chat as releases before had it, with no upgrades: the first runtimes hold them back. */
const before = { ...chat, upgrades: [] };
/** And with its turns not taken: what it emitted is delivered again as the deploy starts. */
const { "chat.turn": _turn, ...others } = chat.processors!;
const halted = { ...before, processors: others };

const at = (n: number) => new Date(Date.parse("2026-12-17T12:00:00.000Z") + n * 1000).toISOString();
const ana = { kind: "person", id: "ana" };

/** Where the lead's runs work, and what they answer: Ana's first message. */
type Where = { thread: string; trigger: string };

/** A step of `run`'s that sent what `to` says, and what it sent: messages as rc.105 kept them. */
const sent = (thread: string, run: string, to: string, n: number) => [
  {
    _id: `${run}:0`,
    thread,
    from: "lead",
    to: [],
    text: "",
    private: true,
    turn: run,
    toolCalls: [{ id: "c0", name: "send_message", input: { to, text: "Check." }, output: "sent" }],
    at: at(n),
  },
  { _id: `${run}:0:0`, thread, from: "lead", to: [to], text: "Check.", hops: 1, at: at(n) },
];
/** The helper's reply to `to`, from the thread. */
const reply = (thread: string, id: string, to: string) => ({
  _id: id,
  thread,
  from: "helper",
  to: ["lead"],
  text: "checked",
  replyTo: to,
  hops: 1,
  at: at(3),
});
/** Its call, for a run that answers `trigger` in `thread`. */
const call = (where: Where, run: string, more: Record<string, unknown>) => ({
  _id: `${run}:0:0`,
  turn: run,
  agent: "lead",
  thread: where.thread,
  trigger: where.trigger,
  hops: 0,
  by: ana,
  to: ["helper"],
  pending: ["helper"],
  at: at(1),
  ...more,
});
const answer = (where: Where, run: string, more: Record<string, unknown> = {}) => ({
  _id: `${run}:reply`,
  thread: where.thread,
  from: "lead",
  to: ["ana"],
  text: "done",
  turn: run,
  replyTo: where.trigger,
  hops: 0,
  at: at(2),
  ...more,
});

/** A conversation, and in it what rc.105 left: one of each kind of call. */
async function fixture(open: () => Store | Promise<Store>) {
  const runtime = await createRuntime({
    store: await open(),
    features: [models, before, seed],
  });
  try {
    const { thread, message: trigger } = await runtime.call<{ thread: string; message: string }>(
      "chat.send",
      { text: "hi", from: "ana", to: [] },
    );
    const where = { thread, trigger };
    await runtime.idle();
    await runtime.call("test.seed", {
      messages: [
        // Waiting on the helper.
        ...sent(thread, "wait", "helper", 1),
        // Told of the helper's reply when it comes; it answered meanwhile.
        ...sent(thread, "told", "helper", 1),
        answer(where, "told"),
        // Its reply came in, and nothing resumed it yet.
        ...sent(thread, "due", "helper", 1),
        // Stopped while it waited: its call settled, silently.
        ...sent(thread, "stopped", "helper", 1),
        answer(where, "stopped", { text: "(stopped)", stopped: true }),
        // Waiting, and its reply is there already: written past what settled its call.
        ...sent(thread, "early", "helper", 1),
        reply(thread, "r-early", "early:0:0"),
        // Told: its reply came and settled its call, and `chat.call` never woke it.
        ...sent(thread, "woke", "helper", 1),
        answer(where, "woke"),
        reply(thread, "r1", "woke:0:0"),
        // Told, and woken already.
        ...sent(thread, "already", "helper", 1),
        answer(where, "already"),
      ],
      calls: [
        call(where, "wait", { mode: "await", parked: "wait:0" }),
        call(where, "told", { mode: "notify" }),
        call(where, "due", { mode: "await", parked: "due:0", pending: [], settledBy: "r0" }),
        call(where, "stopped", { mode: "await", parked: "stopped:0", pending: [], silent: true }),
        call(where, "early", { mode: "await", parked: "early:0" }),
        call(where, "woke", { mode: "notify", pending: [], settledBy: "r1", replyHops: 1 }),
        call(where, "already", { mode: "notify", pending: [], settledBy: "r2", replyHops: 1 }),
        {
          ...call(where, "job", { mode: "notify", kind: "job" }),
          job: { computer: "c1", id: "job-1", name: "build", scope: {}, in: "s1" },
        },
      ],
    });
    await runtime.call("test.woke", { id: "already:0:0:settled" });
    // Delivered as they were then (here, to nobody: the agents come with the deploy).
    await runtime.idle();
    return { thread, trigger };
  } finally {
    await runtime.close();
  }
}

/** Each kind of store, opened again by each runtime (one closing it closes it). */
const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
  pglite: () => {
    const path = tempDir();
    return () => postgresStore({ url: `file://${path}` });
  },
};

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: the old calls are kept as replies go back now, and go`, async () => {
    const open = place();
    const { thread, trigger } = await fixture(open);
    let store = await open();
    const doc = async (id: string) => (await store.findOne("message", { _id: id })) as Message;
    // A dry run says what it would do, and writes nothing.
    const quiet = await createRuntime({ store, features: [models, before, seed, cast] });
    try {
      const dry = await quiet.call("chat.upgradeCalls", { dryRun: true }, { actor: maintainer });
      assertEquals(dry, { calls: 7, open: 3, resumed: 1, woken: 2, deleted: 0 });
      assertEquals((await store.find("call", {})).length, 8);
      assertEquals((await doc("wait:0")).awaits, undefined);
    } finally {
      await quiet.close();
    }
    // The first start with it runs it, once.
    store = await open();
    const runtime = await createRuntime({ store, features: [models, chat, seed, cast] });
    try {
      await runtime.idle();
      // Only the job's call is left, for computers.
      assertEquals((await store.find("call", {})).map((c) => c._id), ["job:0:0"]);
      // Waiting: its step waits on the helper, and its message is its run's.
      assertEquals((await doc("wait:0")).awaits, ["wait:0:0\nhelper"]);
      const asked = await doc("wait:0:0");
      assertEquals([asked.turn, asked.mode, asked.step, asked.home], [
        "wait",
        "await",
        "wait:0",
        { thread, trigger, hops: 0, by: ana },
      ]);
      // Told: its message is its run's, in notify mode; it waits on nothing.
      assertEquals([(await doc("told:0:0")).mode, (await doc("told:0")).awaits], [
        "notify",
        undefined,
      ]);
      // Due: resumed, and it answered.
      assertEquals((await doc("due:0")).awaits, []);
      assertEquals((await doc("due:reply"))?.text, "lead goes on");
      // Its reply there already: checked off as its step's `awaits` were written, and resumed.
      assertEquals((await doc("early:0")).awaits, []);
      assertEquals((await doc("early:reply"))?.text, "lead goes on");
      // Woken of its reply, as `chat.call` would have: answering it, for Ana.
      const woken = (await store.events(0)).filter((e) => e.id === "woke:0:0:settled");
      assertEquals(woken.map((e) => e.data), [
        { thread, agent: "lead", trigger: "r1", hops: 1, by: ana },
      ]);
      assertEquals((await doc("woke:0:0:settled:reply"))?.text, "lead goes on");
      // Woken already: its wake stays the one there was.
      const already = (await store.events(0)).filter((e) => e.id === "already:0:0:settled");
      assertEquals(already.map((e) => e.type), ["test.woke"]);
      // Stopped: as it was.
      assertEquals([(await doc("stopped:0")).awaits, (await doc("stopped:0:0")).mode], [
        undefined,
        undefined,
      ]);

      // The helper replies to each after the deploy.
      for (const [i, run] of ["wait", "told"].entries()) {
        await runtime.call("test.write", {
          doc: {
            _id: `late-${i}`,
            thread,
            from: "helper",
            to: ["lead"],
            text: "checked",
            replyTo: `${run}:0:0`,
            hops: 1,
            at: new Date().toISOString(),
          },
        });
      }
      await runtime.idle();
      const events = await store.events(0);
      const lead = events.filter((e) => e.type === "turn.requested" && e.data.agent === "lead");
      // Waiting resumed, once; told woke at home, a notification.
      assertEquals(lead.map((e) => e.id).sort(), [
        "due:due:0:resumed",
        "early:early:0:resumed",
        "late-1:lead:notified",
        "wait:wait:0:resumed",
        "woke:0:0:settled",
      ]);
      assertEquals((await doc("wait:reply"))?.text, "lead goes on");
      assert(!(await doc("stopped:0")).awaits);

      // Run again: nothing left to do.
      const again = await runtime.call("chat.upgradeCalls", {}, { actor: maintainer });
      assertEquals(again, { calls: 0, open: 0, resumed: 0, woken: 0, deleted: 0 });
    } finally {
      await runtime.close();
    }
  });
}

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: a parked run delivered again as the deploy starts waits on its replies`, async () => {
    const open = place();
    const first = await createRuntime({ store: await open(), features: [models, halted, seed] });
    let where: Where;
    try {
      const { thread, message } = await first.call<{ thread: string; message: string }>(
        "chat.send",
        { text: "hi", from: "ana", to: [] },
      );
      where = { thread, trigger: message };
      await first.call("test.seed", {
        messages: sent(thread, "wait", "helper", 1),
        calls: [call(where, "wait", { mode: "await", parked: "wait:0" })],
      });
      // Its run parked, and the release stopped before its delivery was done.
      await first.call("test.turn", { id: "wait", ...where });
      await first.idle();
    } finally {
      await first.close();
    }
    const store = await open();
    const doc = async (id: string) => (await store.findOne("message", { _id: id })) as Message;
    const runtime = await createRuntime({ store, features: [models, chat, seed, cast] });
    try {
      await runtime.idle();
      // Delivered again after the upgrade: it finds what it waits on, and goes on waiting.
      assertEquals(await doc("wait:reply"), null);
      assertEquals((await doc("wait:0")).awaits, ["wait:0:0\nhelper"]);
      // The reply resumes it.
      await runtime.call("test.write", {
        doc: { ...reply(where.thread, "late", "wait:0:0"), at: new Date().toISOString() },
      });
      await runtime.idle();
      assertEquals((await doc("wait:reply"))?.text, "lead goes on");
    } finally {
      await runtime.close();
    }
  });
}
