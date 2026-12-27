/**
 * Agents that ask each other: a question back goes in the answer, so nobody who asked for work is
 * asked to take a turn by it, and every ask ends (lib/delivery.ts `askersOf`).
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Send = { to: string | string[]; text: string; mode?: string; in?: string };
/** An agent's next move, from the latest message it sees: what it answers, or sends. */
type Script = (last: string) => string | Send[];

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** Ana's message to the first of the cast, and what came of it, once nothing's left to run. */
async function asked(store: Store, cast: Record<string, Script>) {
  let calls = 0;
  const script: LlmAdapter = {
    async *generate({ connection, messages }) {
      // Far past what any of these takes: agents that would go on forever fail, not hang.
      const move = ++calls > 1_000 ? "Enough." : cast[connection.model](text(messages.at(-1)!));
      if (typeof move === "string") return yield { type: "text", text: move };
      for (const [i, input] of move.entries()) {
        yield { type: "tool_call", call: { id: `${calls}.${i}`, name: "send_message", input } };
      }
    },
  };
  const runtime = await createRuntime({
    store,
    features: [
      models,
      chat,
      defineFeature({
        name: "cast",
        resources: {
          provider: { script: { adapter: "script" } },
          agents: Object.fromEntries(
            Object.keys(cast).map((name) => [name, {
              instructions: `You are ${name}.`,
              model: `script/${name}`,
              tools: ["send_message"],
            }]),
          ),
        },
        adapters: { llm: { script } },
      }),
    ],
  });
  const { thread } = await runtime.call<{ thread: string }>("chat.send", {
    text: "go",
    from: "ana",
    to: [Object.keys(cast)[0]],
  });
  await runtime.idle();
  const history = await runtime.query<Message[]>("message.history", { thread });
  // Each agent's turns: those a message started, not one resumed (`turn`).
  const turns = (await store.events(0))
    .filter((e) => e.type === "turn.requested" && !e.data.turn)
    .map((e) => String(e.data.agent));
  await runtime.close();
  return {
    turns,
    said: history.filter((m) => !m.private).map((m) => `${m.from} to ${m.to}: ${m.text}`),
    refused: history.flatMap((m) =>
      ((m.toolCalls ?? []) as { output: string }[]).map((c) => c.output)
        .filter((output) => output.startsWith("Not sent"))
    ),
  };
}

each("a question back goes in the answer, and who asked gets theirs", async (make) => {
  const { turns, said, refused } = await asked(await make(), {
    lead: (last) =>
      last === "ana: go"
        ? [{ to: "helper", text: "What's the weather?" }]
        : last === "helper: Which city?"
        ? [{ to: "helper", text: "Lisbon." }]
        : `Lead: ${last}`,
    helper: (last) =>
      last === "lead: What's the weather?"
        ? [{ to: "lead", text: "Which city?" }]
        : last.startsWith("Not sent")
        ? "Which city?"
        : "Sunny.",
  });
  assertEquals(said, [
    "ana to lead: go",
    "lead to helper: What's the weather?",
    "helper to lead: Which city?",
    "lead to helper: Lisbon.",
    "helper to lead: Sunny.",
    "lead to ana: Lead: helper: Sunny.",
  ]);
  // The lead took one turn: Ana's.
  assertEquals(turns, ["lead", "helper", "helper"]);
  assertMatch(refused.join(), /^Not sent: lead .*your answer/);
});

each("asked without waiting, a question back goes in the answer too", async (make) => {
  const { said, refused } = await asked(await make(), {
    lead: (last) =>
      last === "ana: go"
        ? [{ to: "helper", text: "What's the weather?", mode: "notify" }]
        : last === "helper: Which city?"
        ? [{ to: "helper", text: "Lisbon." }]
        : last === "helper: Sunny."
        ? "It's sunny."
        : "Asked.",
    helper: (last) =>
      last === "lead: What's the weather?"
        ? [{ to: "lead", text: "Which city?" }]
        : last.startsWith("Not sent")
        ? "Which city?"
        : "Sunny.",
  });
  assertEquals(refused.length, 1);
  assertEquals(said.at(-1), "lead to ana: It's sunny.");
});

each("agents may ask and answer each other for as long as they need", async (make) => {
  // A hundred rounds, each with a question back.
  const { said } = await asked(await make(), {
    lead: (last) => {
      const [, what, n] = /^helper: (Which|Done) (\d+)/.exec(last) ?? [];
      if (what === "Which") return [{ to: "helper", text: `This ${n}` }];
      if (what === "Done" && n === "100") return "All done.";
      return [{ to: "helper", text: `Do ${Number(n ?? 0) + 1}` }];
    },
    helper: (last) => {
      const [, what, n] = /^lead: (Do|This) (\d+)/.exec(last)!;
      return what === "Do" ? `Which ${n}` : `Done ${n}`;
    },
  });
  assertEquals(said.at(-1), "lead to ana: All done.");
  // Ana's message, a hundred of two asks and two answers, and the lead's to her.
  assertEquals(said.length, 402);
});

each("three who ask in a circle: the last answers instead", async (make) => {
  const ask = (to: string): Script => (last) =>
    /: (go|Your view\?)$/.test(last) ? [{ to, text: "Your view?" }] : `(${last})`;
  const { turns, said } = await asked(await make(), {
    north: ask("south"),
    south: ask("west"),
    west: ask("north"),
  });
  assertEquals(turns, ["north", "south", "west"]);
  assertMatch(said.at(-1)!, /^north to ana: \(south: \(west: \(Not sent: north /);
});

for (const [how, to] of Object.entries({ "one message to all": true, "a message each": false })) {
  each(`agents who always ask every other finish by themselves: ${how}`, async (make) => {
    const all = ["north", "south", "west"];
    const ask = (me: string): Script => (last) => {
      const others = all.filter((name) => name !== me);
      if (/: (go|Your view\?)$/.test(last)) {
        return to
          ? [{ to: others, text: "Your view?" }]
          : others.map((name) => ({ to: name, text: "Your view?" }));
      }
      // Told who can't be asked, it asks who's left.
      const left = others.filter((name) => !last.includes(name));
      return to && last.startsWith("Not sent") && left.length
        ? [{ to: left, text: "Your view?" }]
        : `${me}'s view.`;
    };
    const { turns, said } = await asked(
      await make(),
      Object.fromEntries(all.map((name) => [name, ask(name)])),
    );
    // Both are asked by north, and each asks the other, who has nobody left to ask.
    assertEquals(turns.toSorted(), ["north", "south", "south", "west", "west"]);
    assertEquals(said.at(-1), "north to ana: north's view.");
  });
}

each(
  "word to who asked, there, is said and starts no turn; elsewhere it isn't sent",
  async (make) => {
    const { turns, said, refused } = await asked(await make(), {
      lead: (last) =>
        last === "ana: go"
          ? [{ to: "helper", text: "Check it.", mode: "notify" }]
          : last === "helper: Checked."
          ? "All checked."
          : "Asked.",
      helper: (last) =>
        last === "lead: Check it."
          ? [
            { to: "lead", text: "Halfway.", mode: "notify" },
            { to: "lead", text: "Take this on.", mode: "notify", in: "subthread" },
          ]
          : "Checked.",
    });
    assert(said.includes("helper to lead: Halfway."));
    assertEquals(refused.length, 1);
    // Neither word nor answer starts a turn of the lead's: Ana's waits for the answer.
    assertEquals(turns, ["lead", "helper"]);
    assertEquals(said.at(-1), "lead to ana: All checked.");
  },
);
