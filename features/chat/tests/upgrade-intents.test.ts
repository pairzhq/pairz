/**
 * The intents of releases before rc.106 (`chat.upgradeIntents`), as those
 * releases wrote them: an open one becomes the step it was, with what each
 * call returned, and its run goes on from the next step; a call that never
 * returned says so, a message that it wasn't sent, and one that asked, that
 * it wasn't asked (its request goes, found by the call it ran as, an
 * earlier step's when it ran again once answered). A run that answered keeps nothing of
 * it, and a step written meanwhile stays as it is. A request still waiting
 * from before gets what a no tells the agent. Every intent goes. A dry run
 * writes nothing, and running it again changes nothing.
 */
import { assertEquals, assertStringIncludes } from "@std/assert";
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
import { type Approval, chat, type Message, type Step } from "../mod.ts";
import { CUT_SHORT, NOT_SENT } from "../lib/delivery.ts";
import { NOT_ASKED } from "../actions/chat.upgradeIntents.ts";
import { tempDir, tempFile, test } from "../../../testing/mod.ts";

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

/** The agent, from the deploy on: told what its step's calls came to, it answers with them. */
const said: LlmAdapter = {
  async *generate({ messages }) {
    const results = messages.filter((m) => m.role === "tool").map((m) => m.text);
    yield { type: "text", text: `lead goes on: ${results.join(" | ")}` };
  },
};

const cast = defineFeature({
  name: "cast",
  resources: {
    provider: { e: { adapter: "e" } },
    agents: { lead: { instructions: "Lead.", model: "e/lead", tools: ["send_message"] } },
  },
  adapters: { llm: { e: said } },
});

const seed = defineFeature({
  name: "seed",
  actions: {
    // What rc.105 left, written as it wrote it: by trusted code.
    "test.seed": defineAction({
      input: { type: "object" },
      run: (
        ctx,
        input: {
          intents: Record<string, unknown>[];
          messages: Record<string, unknown>[];
          approvals: Record<string, unknown>[];
        },
      ) =>
        ctx.as().transaction(async (tx) => {
          await tx.db.collection("intent").insertMany(input.intents);
          await tx.db.collection("message").insertMany(input.messages);
          await tx.db.collection("approval").insertMany(input.approvals);
        }),
    }),
    // A run going on, as its delivery after the deploy does: from the step after its last.
    "test.resume": defineAction({
      input: { type: "object" },
      run: (ctx, input: { thread: string; trigger: string; turn: string }) =>
        ctx.as().emit("turn.requested", { ...input, agent: "lead", hops: 0 }),
    }),
  },
});

/** Chat as releases before had it, with no upgrades: the first runtimes hold them back. */
const before = { ...chat, upgrades: [] };

const at = (n: number) => new Date(Date.parse("2026-12-17T12:00:00.000Z") + n * 1000).toISOString();

/** A step of `run`'s, as rc.105 wrote its intent: four calls, the first returned. */
const intent = (thread: string, run: string, more: Record<string, unknown> = {}) => ({
  _id: run,
  thread,
  agent: "lead",
  step: 0,
  text: "On it.",
  calls: [
    { id: "c0", name: "look", input: { q: "a" } },
    { id: "c1", name: "look", input: { q: "b" } },
    { id: "c2", name: "send_message", input: { to: "ana", text: "Hi." } },
    { id: "c3", name: "approve", input: {} },
  ],
  outputs: { 0: "found a" },
  asks: { 3: { to: "ana", text: "May I?" } },
  at: at(1),
  ...more,
});

/** A request asked in a turn, as rc.105 wrote it (no `doing`). */
const request = (thread: string, call: string) => ({
  owner: "ana",
  for: "ana",
  agent: "lead",
  thread,
  work: "launch",
  on: "rocket",
  detail: "the rocket",
  answers: ["once", "deny"],
  call,
  question: `${call}:question`,
  status: "pending",
  at: at(1),
});

/** A conversation, and in it what rc.105 left: an open intent, and the other kinds. */
async function fixture(open: () => Store | Promise<Store>) {
  const runtime = await createRuntime({
    store: await open(),
    features: [models, before, seed],
  });
  try {
    const { thread, message } = await runtime.call<{ thread: string; message: string }>(
      "chat.send",
      { text: "hi", from: "ana", to: [] },
    );
    await runtime.idle();
    await runtime.call("test.seed", {
      intents: [
        // Cut short mid-step: its delivery goes on after the deploy.
        intent(thread, "open"),
        // It answered (a Stop's "(stopped)"): nothing to keep.
        intent(thread, "answered"),
        // Its step was written meanwhile: kept as it is.
        intent(thread, "written"),
        // A step running again the call its step before asked with, which asked again, as itself.
        intent(thread, "again", {
          step: 1,
          calls: [{ id: "c3:answered", name: "approve", input: {} }],
          outputs: {},
          asks: { 0: { to: "ana", text: "May I, there too?" } },
          again: { 0: { call: "again:0:3", question: "again:0:3:question" } },
        }),
      ],
      messages: [
        {
          _id: "answered:reply",
          thread,
          from: "lead",
          to: ["ana"],
          text: "(stopped)",
          stopped: true,
          turn: "answered",
          at: at(2),
        },
        {
          _id: "written:0",
          thread,
          from: "lead",
          to: [],
          private: true,
          text: "Written.",
          toolCalls: [{ id: "c0", name: "look", input: { q: "a" }, output: "found a" }],
          turn: "written",
          at: at(2),
        },
      ],
      approvals: [
        // The open step's ask: its question never went with a step.
        request(thread, "open:0:3"),
        // A parked run's ask, waiting on its person's answer.
        request(thread, "parked:0:0"),
        // The asked-again call's ask, under its own call, and its question that never went.
        { ...request(thread, "again:0:3"), on: "launchpad", question: "again:1:0:question" },
      ],
    });
    return { thread, trigger: message };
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
  test(`${kind}: the old intents are kept as the steps they were, and go`, async () => {
    const open = place();
    const { thread, trigger } = await fixture(open);
    let store = await open();
    const doc = async (id: string) => (await store.findOne("message", { _id: id })) as Message;
    const request = async (call: string) =>
      (await store.findOne("approval", { call })) as Approval | null;
    // A dry run says what it would do, and writes nothing.
    const quiet = await createRuntime({ store, features: [models, before, seed, cast] });
    try {
      const dry = await quiet.call("chat.upgradeIntents", { dryRun: true }, { actor: maintainer });
      assertEquals(dry, { intents: 4, steps: 2, withdrawn: 2, told: 1, deleted: 0 });
      assertEquals((await store.find("intent", {})).length, 4);
      assertEquals(await doc("open:0"), null);
    } finally {
      await quiet.close();
    }
    // The first start with it runs it, once.
    store = await open();
    const runtime = await createRuntime({ store, features: [models, chat, seed, cast] });
    try {
      await runtime.idle();
      assertEquals(await store.find("intent", {}), []);
      // The open one is its step: what returned, and what never did.
      const step = await doc("open:0");
      assertEquals([step.thread, step.from, step.text, step.turn, step.private], [
        thread,
        "lead",
        "On it.",
        "open",
        true,
      ]);
      assertEquals((step.toolCalls as Step[]).map((c) => [c.id, c.output]), [
        ["c0", "found a"],
        ["c1", CUT_SHORT],
        ["c2", NOT_SENT],
        ["c3", NOT_ASKED],
      ]);
      // Its ask goes; the parked run's waits on, saying what a no tells its agent.
      assertEquals(await request("open:0:3"), null);
      assertEquals((await request("parked:0:0"))?.doing, "do this");
      // The asked-again call's ask goes too: no card is left for a question never asked.
      assertEquals(await request("again:0:3"), null);
      assertEquals(
        ((await doc("again:1")).toolCalls as Step[]).map((c) => [c.id, c.output]),
        [["c3:answered", NOT_ASKED]],
      );
      // The answered run keeps nothing; the written step is as it was.
      assertEquals(await doc("answered:0"), null);
      assertEquals((await doc("written:0")).text, "Written.");

      // Its run goes on from the next step: its model reads what the step's calls came to (and
      // the written one's, in the same conversation).
      await runtime.call("test.resume", { thread, trigger, turn: "open" });
      await runtime.idle();
      assertStringIncludes(
        (await doc("open:reply")).text!,
        `found a | ${CUT_SHORT} | ${NOT_SENT} | ${NOT_ASKED}`,
      );

      // Run again: nothing left to do.
      const again = await runtime.call("chat.upgradeIntents", {}, { actor: maintainer });
      assertEquals(again, { intents: 0, steps: 0, withdrawn: 0, told: 0, deleted: 0 });
    } finally {
      await runtime.close();
    }
  });
}
