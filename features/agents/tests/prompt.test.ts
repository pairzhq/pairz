/**
 * `thread.prompt` as a person reads it: its turn part is what the agent
 * would be told next, counting what it was told already (`told`, private),
 * which the person still never reads.
 */
import { assert, assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message, type Prompt } from "../chat/mod.ts";
import { test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const today = (day: string) => `<context name="today">\nIt's ${day}.\n</context>`;
const text = (m: LlmMessage) => m.text ?? "";

test("a person's thread.prompt tells the agent only what's new, and shows nothing it was told", async () => {
  const sent: LlmMessage[][] = [];
  const script: LlmAdapter = {
    async *generate({ messages }) {
      sent.push(messages);
      yield { type: "text", text: "ok" };
    },
  };
  let day = "Saturday";
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { script: { adapter: "script" } },
      agents: { lead: { instructions: "Help.", model: "script/lead", default: true } },
      context: { today: { place: "turn" } },
    },
    views: { "context:today": () => `It's ${day}.` },
    adapters: { llm: { script } },
  });
  const runtime = await createRuntime({ store: memoryStore(), features: [models, chat, app] });
  try {
    const say = async (words: string, thread?: string) => {
      const { thread: id } = await runtime.call<{ thread: string }>(
        "chat.send",
        { text: words, ...(thread ? { thread } : {}) },
        { actor: ana },
      );
      await runtime.idle();
      return id;
    };
    const read = (thread: string) =>
      runtime.query<Prompt>("thread.prompt", { thread, agent: "lead" }, { actor: ana });
    const thread = await say("hi");
    assertEquals(text(sent[0].at(-1)!), today("Saturday"), "told once, after the conversation");

    // Told already: nothing new in what Ana reads, nor in the next call.
    const told = await read(thread);
    assertEquals(told.turn, []);
    await say("and now?", thread);
    assertEquals(sent[1].filter((m) => text(m) === today("Saturday")).length, 1, "not again");
    assertEquals(text(sent[1].at(-1)!), "ana: and now?");

    // Changed: what Ana reads is what it's told next.
    day = "Sunday";
    const changed = await read(thread);
    assertEquals(changed.turn, [{ name: "today", text: today("Sunday") }]);
    await say("and tomorrow?", thread);
    assertEquals(text(sent[2].at(-1)!), today("Sunday"));

    // What it was told stays the agent's: not in her prompt's history, nor her reads.
    assert(!JSON.stringify(await read(thread)).includes("It's "), "nothing it was told");
    const seen = await runtime.query<Message[]>("message.history", { thread }, { actor: ana });
    assert(seen.some((m) => m.from === "lead") && seen.every((m) => !("told" in m)));
    // Trusted code reads it whole, where it was told.
    const whole = await runtime.query<Prompt>("thread.prompt", { thread, agent: "lead" });
    assertEquals(whole.history.filter((m) => text(m).startsWith("<context")).map(text), [
      today("Saturday"),
      today("Sunday"),
    ]);
  } finally {
    await runtime.close();
  }
});
