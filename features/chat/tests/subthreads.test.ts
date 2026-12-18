/**
 * Subthreads by choice, and visible: `send_message` goes in the conversation
 * unless the agent asks for a subthread, channels too; from a subthread,
 * `in: "parent"` posts in the thread it hangs from, through the same send;
 * and an agent always knows where it is: a line in its prompt in a
 * subthread, a marker where the subthread starts, and a label on what was
 * written elsewhere. Agents run a scripted model.
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { type Agent, chat, type ChatSettings, type Message, type Step } from "../mod.ts";
import { STARTS } from "../lib/places.ts";
import { sendTool } from "../lib/send.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Move = string | { text?: string; send?: Record<string, unknown>[] };
/** An agent's next move, from what it sees (`last`: its latest message). */
type Script = (seen: { messages: LlmMessage[]; last: LlmMessage; turn: number }) => Move;

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

async function start(
  make: () => Store | Promise<Store>,
  cast: Record<string, Omit<Agent, "instructions" | "model"> & { script: Script }>,
  settings: ChatSettings = {},
) {
  /** Every model call: whose, what it was told (instructions) and what it saw. */
  const calls: { agent: string; instructions?: string; messages: LlmMessage[] }[] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages, instructions }) {
      const agent = connection.model;
      const turn = calls.filter((c) => c.agent === agent).length;
      const move = cast[agent].script({ messages, last: messages.at(-1)!, turn });
      calls.push({ agent, instructions, messages });
      if (typeof move === "string") return yield { type: "text", text: move };
      if (move.text) yield { type: "text", text: move.text };
      for (const [i, input] of (move.send ?? []).entries()) {
        yield { type: "tool_call", call: { id: `c${turn}.${i}`, name: "send_message", input } };
      }
    },
  };
  const app = defineFeature({
    name: "cast",
    resources: {
      provider: { script: { adapter: "script" } },
      agents: Object.fromEntries(
        Object.entries(cast).map(([name, { script: _, ...agent }]) => [
          name,
          { instructions: `You are ${name}.`, model: `script/${name}`, ...agent },
        ]),
      ),
      chat: settings,
    },
    adapters: { llm: { script } },
  });
  const store = await make();
  const runtime = await createRuntime({ store, features: [models, chat, app], executors: 2 });
  const send = async (input: Record<string, unknown>) => {
    const sent = await runtime.call<{ thread: string; message: string }>("chat.send", input);
    await runtime.idle();
    return sent;
  };
  const history = (thread: string) => runtime.query<Message[]>("message.history", { thread });
  /** The threads each agent's turns were asked for in, in order. */
  const turns = async (agent: string) =>
    (await store.events(0))
      .filter((e) => e.type === "turn.requested" && e.data.agent === agent)
      .map((e) => e.data.thread as string);
  return { runtime, store, calls, send, history, turns };
}

test("send_message says the conversation is the default, and a subthread only by choice", () => {
  const tool = sendTool([["east", { instructions: "", model: "m" }]], [], true);
  assert(!tool.description.includes("side work"), tool.description);
  assertMatch(tool.description, /Left out, it's thread: here, in this conversation/);
  assertMatch(tool.description, /subthread, only if you choose to/);
  assertMatch(tool.description, /parent, from a subthread: the thread it hangs from/);
  // Channels still keep new threads for when someone asks.
  assertMatch(tool.description, /start a new_thread only when someone asks for one/);
  const place = (tool.input as { properties: { in: { enum: string[] } } }).properties.in;
  assertEquals(place.enum, ["thread", "subthread", "parent", "new_thread"]);
});

each("a message goes in the conversation by default, in channels too", async (make) => {
  const { runtime, store, calls, send, history, turns } = await start(make, {
    lead: {
      tools: ["send_message"],
      script: ({ turn, last }) =>
        turn === 0 ? { send: [{ to: "helper", text: "Check the numbers." }] } : `ok: ${text(last)}`,
    },
    helper: { script: () => "numbers ok" },
  }, { channels: true });
  const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
  const said = await history(thread);
  const asked = said.find((m) => m.text === "Check the numbers.")!;
  assertEquals([asked.thread, asked.subthread], [thread, undefined]);
  // The helper answered here, and nothing was labelled: it's all this conversation.
  assertEquals(await turns("helper"), [thread]);
  assertEquals(said.at(-1)!.text, "ok: helper: numbers ok");
  // No subthread was made, and nobody was told of one.
  assertEquals(await store.find("thread", { fork: true }), []);
  assert(calls.every((c) => !c.instructions?.includes("You're in a subthread")));
  await runtime.close();
});

each(
  'in: "subthread" opens one: the agent there is told where it is, and the marker shows where it starts',
  async (make) => {
    const { runtime, calls, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] }
            : `Done: ${text(last)}`,
      },
      helper: { tools: ["send_message"], script: ({ turn }) => `numbers ok (${turn})` },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"], title: "Launch" });
    const asked = (await history(thread)).find((m) => m.text === "Check the numbers.")!;
    assert(asked.subthread);
    assertEquals(await turns("helper"), [asked.subthread]);
    const [first] = calls.filter((c) => c.agent === "helper");
    // The line in its prompt: where it is, what opened it, and how to post up.
    assertMatch(
      first.instructions!,
      /You're in a subthread of "Launch", opened from lead's message "Check the numbers."\. Your answers stay in it\. Messages before "\[subthread starts here\]" are from the thread it hangs from\. To post in the thread it hangs from, send_message with in: "parent"\./,
    );
    // What it inherited, then the marker, before the message that opened it.
    assertEquals(first.messages.map(text), ["ana → lead: go", STARTS, "lead: Check the numbers."]);
    // The lead, back home, isn't in a subthread: no line; the reply says where it was written.
    const lead = calls.filter((c) => c.agent === "lead");
    assert(lead.every((c) => !c.instructions?.includes("You're in a subthread")));
    assertEquals(
      text(lead[1].messages.at(-1)!),
      '[in subthread "Check the numbers."] helper: numbers ok (0)',
    );
    // Later in the subthread the marker stays where it starts.
    await send({ thread: asked.subthread, text: "@helper and the tax?", from: "ana" });
    const again = calls.filter((c) => c.agent === "helper")[1].messages.map(text);
    assertEquals(again, [
      "ana → lead: go",
      STARTS,
      "lead: Check the numbers.",
      "numbers ok (0)",
      "ana: @helper and the tax?",
    ]);
    await runtime.close();
  },
);

each(
  'in: "parent" posts in the thread a subthread hangs from: who it\'s for runs there, and the reply comes back to the subthread',
  async (make) => {
    const { calls, runtime, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] }
            : `Done: ${text(last)}`,
      },
      helper: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "scout", text: "What's the total?", in: "parent" }] }
            : `Total: ${text(last)}`,
      },
      scout: { script: () => "42" },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const main = await history(thread);
    const asked = main.find((m) => m.text === "Check the numbers.")!;
    // Said in the main thread, by the helper working in the subthread; the scout answered there.
    const up = main.find((m) => m.text === "What's the total?")!;
    assertEquals([up.thread, up.from, up.to, up.subthread], [
      thread,
      "helper",
      ["scout"],
      undefined,
    ]);
    assertEquals(await turns("scout"), [thread]);
    assertEquals(main.find((m) => m.replyTo === up._id)?.from, "scout");
    // What the helper was told, and where its run resumed: in the subthread, with the reply
    // labelled.
    const step = (await history(asked.subthread!)).find((m) => m.from === "helper" && m.private)!;
    assertMatch(
      String((step.toolCalls as Step[])[0].output),
      /^Sent to scout in the thread this subthread hangs from/,
    );
    assertEquals(new Set(await turns("helper")), new Set([asked.subthread]));
    const resumed = calls.filter((c) => c.agent === "helper")[1];
    assertEquals(text(resumed.messages.at(-1)!), "[in the main conversation] scout: 42");
    // And the lead got the helper's answer, from the subthread.
    assertEquals(
      main.at(-1)!.text,
      'Done: [in subthread "Check the numbers."] helper: Total: [in the main conversation] ' +
        "scout: 42",
    );
    await runtime.close();
  },
);

each('in: "parent" outside a subthread is refused, and nothing is sent', async (make) => {
  const { runtime, send, history, turns } = await start(make, {
    lead: {
      tools: ["send_message"],
      script: ({ turn, last }) =>
        turn === 0
          ? { send: [{ to: "helper", text: "Check.", in: "parent" }] }
          : `Told: ${text(last)}`,
    },
    helper: { script: () => "checked" },
  });
  const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
  const said = await history(thread);
  assertEquals(said.filter((m) => m.text === "Check.").length, 0);
  assertEquals(await turns("helper"), []);
  assertEquals(
    said.at(-1)!.text,
    "Told: Not sent: you're not in a subthread, and in: parent posts in the thread a " +
      "subthread hangs from. To post here, leave in out.",
  );
  await runtime.close();
});
