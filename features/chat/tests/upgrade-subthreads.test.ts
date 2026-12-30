/**
 * What rc.126 left between threads (`chat.upgradeSubthreads`), kept as each stands alone: a turn
 * waiting on an answer from a subthread goes on, unless it waits on one here too; an answer given
 * in one is kept for the agent that asked from here; and an empty ending is that agent's alone. A
 * dry run only says so.
 */
import { assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

/** A release before this one: its upgrades don't run by themselves. */
const before = { ...chat, upgrades: [] };

const script: LlmAdapter = {
  async *generate({ connection }) {
    yield { type: "text", text: `${connection.model} goes on` };
  },
};
const app = defineFeature({
  name: "app",
  resources: {
    provider: { m: { adapter: "m" } },
    agents: {
      lead: { instructions: "Lead.", model: "m/lead", tools: ["send_message"] },
      helper: { instructions: "Help.", model: "m/helper" },
    },
  },
  adapters: { llm: { m: script } },
});

const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
};

const at = (n: number) => new Date(Date.parse("2026-12-30T10:00:00.000Z") + n * 1000).toISOString();

/** A step of lead's `run` that sent helper these, each here or in a subthread of its own. */
const step = (run: string, mode: string, places: ("here" | "below")[]) => {
  const sent = places.map((place, i) => ({
    _id: `${run}:0:${i}`,
    thread: "t",
    from: "lead",
    to: ["helper"],
    text: "Check.",
    ...(place === "below" ? { subthread: `${run}:0:${i}:sub` } : {}),
    mode,
    step: `${run}:0`,
    home: { thread: "t", trigger: "ask", hops: 0 },
    hops: 1,
    turn: run,
    at: at(2),
  }));
  return [{
    _id: `${run}:0`,
    thread: "t",
    from: "lead",
    to: [],
    private: true,
    toolCalls: sent.map((m) => ({ id: m._id, name: "send_message", input: {}, output: "Sent." })),
    ...(mode === "await" ? { awaits: sent.map((m) => `${m._id}\nhelper`) } : {}),
    turn: run,
    at: at(1),
  }, ...sent];
};

const left = [
  { _id: "ask", thread: "t", from: "ana", to: ["lead"], text: "go", hops: 0, at: at(0) },
  ...step("waits", "await", ["below"]),
  ...step("both", "await", ["below", "here"]),
  // It went on, and was answered below; and here, by one with nothing to say.
  ...step("told", "notify", ["below", "here"]),
  ...["below", "here"].map((place, i) => ({
    _id: `answer-${place}`,
    thread: place === "here" ? "t" : "told:0:0:sub",
    from: "helper",
    to: ["lead"],
    text: place === "here" ? "" : "Checked.",
    ...(place === "here" ? { silent: true } : {}),
    replyTo: `told:0:${i}`,
    hops: 2,
    at: at(3),
  })),
];

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: what rc.126 left between threads is kept as each stands alone`, async () => {
    const open = place();
    let store = await open();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.insert("thread", [{ _id: "t", at: at(0) }]);
      await tx.insert("message", left);
    });
    const doc = async (id: string) => await store.findOne("message", { _id: id }) as Message | null;
    const did = { answers: 1, waits: 2, silent: 1 };
    const quiet = await createRuntime({ store, features: [models, before, app] });
    try {
      assertEquals(
        await quiet.call("chat.upgradeSubthreads", { dryRun: true }, { actor: maintainer }),
        did,
      );
      assertEquals((await doc("waits:0"))?.awaits?.length, 1);
      assertEquals(await doc("answer-below:also"), null);
    } finally {
      await quiet.close();
    }
    store = await open();
    const runtime = await createRuntime({ store, features: [models, chat, app] });
    try {
      await runtime.idle();
      // It goes on, and answers Ana; the one that waits here too still does.
      const answer = await doc("waits:reply");
      assertEquals([answer?.to, answer?.text], [["ana"], "lead goes on"]);
      assertEquals((await doc("both:0"))?.awaits, ["both:0:1\nhelper"]);
      assertEquals(await doc("both:reply"), null);
      // Lead still reads what it was answered below, here; people read it there alone.
      const kept = await doc("answer-below:also");
      assertEquals([kept?.thread, kept?.also, kept?.text, kept?.private], [
        "t",
        "told:0:0:sub",
        "Checked.",
        true,
      ]);
      assertEquals((await doc("answer-below"))?.private, undefined);
      assertEquals((await doc("answer-here"))?.private, true);
    } finally {
      await runtime.close();
    }
  });
}
