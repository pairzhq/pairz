/**
 * Threads stand alone: what's said in a subthread is read, answered and waited for there, and an
 * agent sends up what the thread it hangs from needs (`also`), which wakes only whom it's to, there.
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Send = Record<string, unknown>;
type Seen = { last: string; all: string; sub: boolean };
type Script = (seen: Seen) => string | Send[];

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** Ana's message to the first of the cast, and what came of it. */
async function asked(store: Store, cast: Record<string, Script>) {
  let calls = 0;
  const script: LlmAdapter = {
    async *generate({ connection, messages, instructions }) {
      const sub = (instructions ?? "").includes("You're in a subthread");
      // In a subthread, once Ana has been answered: what's said comes in one order.
      if (sub) {
        while (!(await store.findOne("message", { thread: "main", to: "ana" }))) {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      }
      const move = ++calls > 60 ? "" : cast[connection.model]({
        last: text(messages.at(-1)!),
        all: messages.map(text).join("\n"),
        sub,
      });
      if (typeof move === "string") {
        if (move) yield { type: "text", text: move };
      } else {
        for (const [i, input] of move.entries()) {
          yield { type: "tool_call", call: { id: `${calls}.${i}`, name: "send_message", input } };
        }
      }
      yield { type: "stop", reason: "end" };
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
  await runtime.call("chat.send", {
    thread: "main",
    text: "go",
    from: "ana",
    to: [Object.keys(cast)[0]],
  });
  await runtime.idle();
  const messages = (await store.find("message", {}, { sort: { at: 1 } })) as Message[];
  const turns = (await store.events(0))
    .filter((e) => e.type === "turn.requested" && !e.data.turn)
    .map((e) => `${e.data.agent}${e.data.thread === "main" ? "" : " below"}`);
  await runtime.close();
  const say = (m: Message) => `${m.from} to ${m.to}: ${m.silent ? "(silent)" : m.text}`;
  const said = messages.filter((m) => !m.private);
  return {
    calls,
    turns,
    messages,
    above: said.filter((m) => m.thread === "main").map(say),
    below: said.filter((m) => m.thread !== "main").map(say),
  };
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};
const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const opens = (to: string | string[], mode?: string) => [{
  to,
  text: "Look into it.",
  in: "subthread",
  ...(mode ? { mode } : {}),
}];

each(
  "an answer in a subthread stays there: it wakes its asker there, and nothing goes up",
  async (make) => {
    for (const mode of [undefined, "await", "notify"]) {
      const { above, below, turns } = await asked(await make(), {
        north: ({ last, sub }) =>
          sub ? "" : last === "ana: go" ? opens("west", mode) : "West is on it.",
        west: () => "Found it.",
      });
      assertEquals(above, [
        "ana to north: go",
        "north to west: Look into it.",
        "north to ana: West is on it.",
      ]);
      assertEquals(below, ["west to north: Found it."]);
      assertEquals(turns, ["north", "west below", "north below"]);
    }
  },
);

each(
  "sent up (also), it's in both, wakes only whom it's to, only above, who answers the person",
  async (make) => {
    let heard = "", there = "";
    const { above, below, turns, messages } = await asked(await make(), {
      north: ({ last, all, sub }) =>
        sub
          ? (there = all, "")
          : last === "ana: go"
          ? opens("west")
          : last.includes("Found it")
          ? (heard = last, "West found it.")
          : "West is on it.",
      west: ({ last }) =>
        last.startsWith("Said here") ? "" : [{ to: "north", text: "Found it.", also: true }],
    });
    assertEquals(above, [
      "ana to north: go",
      "north to west: Look into it.",
      "north to ana: West is on it.",
      "west to north: Found it.",
      "north to ana: West found it.",
    ]);
    assertEquals(below, ["west to north: Found it."]);
    assertEquals(turns, ["north", "west below", "north"]);
    assertEquals(there, "");
    // It says where it came from, on the page (its link back) and to who reads it there.
    const copy = messages.find((m) => m.also)!;
    assertEquals([copy.thread, copy.also], ["main", messages.find((m) => m.subthread)!.subthread]);
    assertMatch(heard, /^\[from subthread \S+:sub\] west: Found it\.$/);
  },
);

each("a copy of itself reports to itself above, once, and nobody answers back", async (make) => {
  const { above, turns } = await asked(await make(), {
    north: ({ last, sub }) =>
      sub
        ? last.startsWith("Said here") ? "" : [{ to: "north", text: "Done.", also: true }]
        : last === "ana: go"
        ? opens("north")
        : last.includes("Done.")
        ? "It's done."
        : "On it.",
  });
  assertEquals(above.slice(2), [
    "north to ana: On it.",
    "north to north: Done.",
    "north to ana: It's done.",
  ]);
  assertEquals(turns, ["north", "north below", "north"]);
});

each("in a subthread, the team works as anywhere: asks wait, there", async (make) => {
  const { below, turns } = await asked(await make(), {
    north: ({ last, sub }) => sub ? "" : last === "ana: go" ? opens("west") : "On it.",
    west: ({ all }) =>
      all.includes("east: Four.") ? "East says four." : [{ to: "east", text: "How many?" }],
    east: () => "Four.",
  });
  assertEquals(below, [
    "west to east: How many?",
    "east to west: Four.",
    "west to north: East says four.",
  ]);
  assertEquals(turns, ["north", "west below", "east below", "north below"]);
});

each("ending with no words: the agent that asked reads it, people see nothing", async (make) => {
  let heard = "";
  const { above, messages } = await asked(await make(), {
    north: ({ last }) =>
      last === "ana: go" ? [{ to: "west", text: "Anything?" }] : (heard = last, "No."),
    west: () => "",
  });
  assertEquals(heard, "west: (ended with nothing to say)");
  assertEquals(above, ["ana to north: go", "north to west: Anything?", "north to ana: No."]);
  assert(messages.find((m) => m.silent)!.private);
});

each("a person who waits sees that it ended with no words", async (make) => {
  const { above } = await asked(await make(), { north: () => "" });
  assertEquals(above, ["ana to north: go", "north to ana: (silent)"]);
});

each("also, outside a subthread, is refused, and so is a place there isn't", async (make) => {
  for (
    const [where, why] of [[{ also: true }, /^Not sent: also is for/], [
      { in: "parent" },
      /^Not sent: in is/,
    ]] as const
  ) {
    let told = "";
    const { above } = await asked(await make(), {
      north: ({ last }) =>
        last === "ana: go" ? [{ to: "west", text: "Hi.", ...where }] : (told = last, "Ok."),
      west: () => "Hm?",
    });
    assertMatch(told, why);
    assertEquals(above, ["ana to north: go", "north to ana: Ok."]);
  }
});
