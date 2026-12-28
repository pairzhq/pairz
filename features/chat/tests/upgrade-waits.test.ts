/**
 * The turns rc.123 left waiting for what they sent in `notify` mode (`chat.upgradeWaits`): the
 * deploy keeps their wait as chat keeps one now, so the reply still to come gives them their answer;
 * a dry run only says so, and a second run changes nothing.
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

/** Lead answers with what it heard last; helper says what it found. */
const script: LlmAdapter = {
  async *generate({ connection, messages }) {
    const last = messages.at(-1)!;
    yield {
      type: "text",
      text: connection.model === "helper"
        ? "Found it."
        : `Heard ${"text" in last ? last.text : "nothing"}`,
    };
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

/** Ana asked lead, which wrote to helper (`notify`), said its words, and waits: as rc.123 kept it. */
const waiting = [
  { _id: "ask", from: "ana", to: ["lead"], text: "go", hops: 0, at: "2026-12-27T10:00:00.000Z" },
  {
    _id: "run:0",
    from: "lead",
    to: [],
    private: true,
    toolCalls: [{ id: "c", name: "send_message", input: {}, output: "Sent.", sent: "run:0:0" }],
    owed: ["run:0:0\nhelper"],
    turn: "run",
    at: "2026-12-27T10:00:01.000Z",
  },
  {
    _id: "run:0:0",
    from: "lead",
    to: ["helper"],
    text: "Find it.",
    mode: "notify",
    step: "run:0",
    home: { thread: "t", trigger: "ask", hops: 0 },
    hops: 1,
    turn: "run",
    at: "2026-12-27T10:00:02.000Z",
  },
  {
    _id: "run:1",
    from: "lead",
    to: [],
    text: "On it.",
    replyTo: "ask",
    awaits: ["run:0:0\nhelper"],
    turn: "run",
    at: "2026-12-27T10:00:03.000Z",
  },
].map((m) => ({ ...m, thread: "t" }));

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: a turn rc.123 left waiting for a notify reply answers when it comes`, async () => {
    const open = place();
    let store = await open();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.insert("thread", [{ _id: "t", at: "2026-12-27T10:00:00.000Z" }]);
      await tx.insert("message", waiting);
    });
    // A dry run says what it would do, and writes nothing.
    const quiet = await createRuntime({ store, features: [models, before, app] });
    try {
      assertEquals(
        await quiet.call("chat.upgradeWaits", { dryRun: true }, { actor: maintainer }),
        { waiting: 1, sent: 1 },
      );
      assertEquals((await store.findOne("message", { _id: "run:0:0" }))?.mode, "notify");
    } finally {
      await quiet.close();
    }
    // The deploy: it runs as the runtime starts; then helper's turn, still to come, answers.
    store = await open();
    const runtime = await createRuntime({ store, features: [models, chat, app] });
    try {
      assertEquals(
        await runtime.call("chat.upgradeWaits", {}, { actor: maintainer }),
        { waiting: 1, sent: 0 },
      );
      await runtime.emit("turn.requested", {
        thread: "t",
        agent: "helper",
        trigger: "run:0:0",
        hops: 1,
      }, { id: "run:0:0:helper" });
      await runtime.idle();
      const said = await runtime.query<Message[]>("message.history", { thread: "t" });
      assertEquals(
        said.filter((m) => !m.private).slice(-2).map((m) => [m.from, m.to, m.text]),
        [["helper", ["lead"], "Found it."], ["lead", ["ana"], "Heard helper: Found it."]],
      );
    } finally {
      await runtime.close();
    }
  });
}
