/**
 * A turn whose models all run out of room while thinking fails where people
 * see it, saying so; and a turn never posts an empty answer: one whose model
 * wrote nothing is a failure, said.
 */
import { assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter, type LlmChunk } from "../../models/mod.ts";
import { chat, type Message, tool } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };

/**
 * A conversation with `south`, whose model answers each call as `reply` says, by its model (and
 * with a tool, `note`, when `noting`).
 */
async function talk(reply: (model: string) => LlmChunk[], text = "A hard one.", noting = false) {
  const asked: string[] = [];
  const model: LlmAdapter = {
    async *generate({ connection }) {
      asked.push(connection.model);
      yield* reply(connection.model);
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { m: { adapter: "m", catalog: false } },
      agents: {
        south: {
          instructions: "Think.",
          model: ["m/first", "m/second"],
          default: true,
          ...(noting ? { tools: ["note"] } : {}),
        },
      },
      ...(noting
        ? { tools: { note: tool({ description: "Notes it.", run: () => "noted" }) } }
        : {}),
    },
    adapters: { llm: { m: model } },
  });
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, app],
  });
  try {
    const { space } = await runtime.call<{ space: string }>("space.personal", {}, { actor: ana });
    const { thread } = await runtime.call<{ thread: string }>("chat.send", { text, in: space }, {
      actor: ana,
    });
    await runtime.idle();
    const said = await runtime.query<Message[]>("message.history", { thread }, { actor: ana });
    return { asked, answer: said.at(-1)! };
  } finally {
    await runtime.close();
  }
}

const OUT: LlmChunk[] = [{ type: "stop", reason: "length" }, {
  type: "usage",
  input: 1,
  output: 9,
}];

test("every model out of room thinking: the turn fails where people see it, saying so", async () => {
  const { asked, answer } = await talk(() => OUT);
  // Each told to answer once (no effort to lower), then the next; once, not again and again.
  assertEquals(asked, ["first", "first", "second", "second"]);
  assertEquals([answer.from, answer.failed], ["south", true]);
  assertEquals(
    answer.text,
    "south failed: it ran out of room while thinking, so it couldn't answer. Try again, or ask " +
      "for less at once.",
  );
});

test("out of room on the first model, the next one answers", async () => {
  const { answer } = await talk((model) =>
    model === "first" ? OUT : [{ type: "text", text: "Here it is." }]
  );
  assertEquals([answer.text, answer.failed], ["Here it is.", undefined]);
});

test("a model that stops by itself with nothing to say ends its turn: no failure, and it's said", async () => {
  const { answer } = await talk(
    () => [{ type: "text", text: "  \n" }, { type: "stop", reason: "end" }],
  );
  assertEquals([answer.from, answer.to, answer.silent, answer.failed], [
    "south",
    ["ana"],
    true,
    undefined,
  ]);
});

for (const [why, stop] of [["refused", "refusal"], ["with no reason given", undefined]] as const) {
  test(`an answer with nothing in it, ${why}, is a failure, said`, async () => {
    const { answer } = await talk(() => [
      { type: "text", text: "  \n" },
      ...(stop ? [{ type: "stop" as const, reason: stop }] : []),
    ]);
    assertEquals([answer.from, answer.failed, answer.silent], ["south", true, undefined]);
    assertEquals(
      answer.text,
      "south failed: its model answered with nothing, so there's no answer. Try again in a moment.",
    );
  });
}

test("out of room, then a failure that isn't final: the turn isn't delivered again", async () => {
  const { asked, answer } = await talk((model) => {
    if (model === "second") throw Object.assign(new Error("bad request"), { status: 404 });
    return OUT;
  });
  // The first model's ladder once, the second once: no delivery again, running it all anew.
  assertEquals(asked, ["first", "first", "second"]);
  assertEquals([answer.from, answer.failed], ["south", true]);
});

test("a turn that did its work through tools may end without a word: not a failure", async () => {
  let calls = 0;
  const { asked, answer } = await talk(
    () =>
      ++calls === 1
        ? [{ type: "tool_call", call: { id: "n1", name: "note", input: {} } }, {
          type: "stop",
          reason: "end",
        }]
        : [{ type: "stop", reason: "end" }],
    "Note it.",
    true,
  );
  assertEquals(asked, ["first", "first"]);
  assertEquals([answer.from, answer.failed ?? false], ["south", false]);
});
