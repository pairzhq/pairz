/**
 * What agents send each other comes back once, with words or without, and what came back asks
 * nothing: agents may ask whoever asked them, and stop when they've nothing more to say.
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Send = { to: string | string[]; text: string; mode?: string; in?: string; thread?: string };
/** An agent's next move, from what it's sent: what it answers ("": it ends with no words), or sends. */
type Script = (
  seen: { last: string; all: string; system: string },
) => string | Send[] | Promise<string | Send[]>;

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

/** How what an agent's told starts, in a turn a reply woke, once it has answered who asked. */
const WOKEN = "[What you sent came back";

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** Ana's message to the first of the cast, and what came of it, once nothing's left to run. */
async function asked(store: Store, cast: Record<string, Script>) {
  let calls = 0;
  const script: LlmAdapter = {
    async *generate({ connection, messages, instructions }) {
      // Far past what any of these takes: agents that would go on forever fail, not hang.
      const move = ++calls > 1_000 ? "Enough." : await cast[connection.model]({
        last: text(messages.findLast((m) => !text(m).startsWith(WOKEN))!),
        all: messages.map(text).join("\n"),
        system: instructions ?? "",
      });
      if (typeof move === "string") {
        if (move) yield { type: "text", text: move };
        return yield { type: "stop", reason: "end" };
      }
      for (const [i, input] of move.entries()) {
        yield { type: "tool_call", call: { id: `${calls}.${i}`, name: "send_message", input } };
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
  await runtime.call("chat.send", { text: "go", from: "ana", to: [Object.keys(cast)[0]] });
  await runtime.idle();
  const messages = (await store.find("message", {}, { sort: { at: 1 } })) as Message[];
  // Each agent's turns: those a message started, not one resumed (`turn`).
  const turns = (await store.events(0))
    .filter((e) => e.type === "turn.requested" && !e.data.turn)
    .map((e) => String(e.data.agent));
  await runtime.close();
  const shown = messages.filter((m) => !m.private);
  assertEquals(shown.filter((m) => m.failed).map((m) => m.text), [], "nobody failed");
  return {
    calls,
    turns,
    messages,
    said: shown.map((m) => `${m.from} to ${m.to}: ${m.silent ? "(silent)" : m.text}`),
  };
}

/** Once `n` of these have come: each waits until its turn in the order given. */
function inOrder(...names: string[]) {
  const gates = names.map(() => Promise.withResolvers<void>());
  gates[0].resolve();
  return async (name: string, words: string) => {
    const i = names.indexOf(name);
    await gates[i].promise;
    // The next one answers after this answer is in.
    setTimeout(() => gates[i + 1]?.resolve(), 30);
    return words;
  };
}

for (const mode of ["notify", "await"]) {
  for (const place of ["here", "in a subthread, one a copy"]) {
    for (const silent of [["west"], ["east", "south", "west"]]) {
      each(
        `${mode}, ${place}: whoever asked three hears of each, though ${
          silent.length > 1 ? "all end" : "the last ends"
        } with nothing to say`,
        async (make) => {
          const copy = place !== "here";
          const say = inOrder("east", "south", "west");
          const word = (name: string) =>
            say(name, silent.includes(name) ? "" : `${name} found it.`);
          const west = copy ? "north" : "west";
          const { said } = await asked(await make(), {
            north: ({ last, all, system }) => {
              if (system.includes("You're in a subthread")) return word("west");
              if (last.endsWith("ana: go")) {
                const sub = copy ? { in: "subthread" } : {};
                return [
                  { to: ["east", "south"], text: "Look into it.", mode, ...sub },
                  { to: west, text: "Look into it.", mode, ...sub },
                ];
              }
              const back = all.split("\n").filter((l) =>
                /found it\.|\(ended with nothing to say\)/.test(l) && !l.startsWith("Summary")
              );
              return back.length < 3 ? "" : `Summary of ${back.length}.`;
            },
            east: () => word("east"),
            south: () => word("south"),
            west: () => word("west"),
          });
          assertEquals(said.filter((m) => m.startsWith("north to ana: Summary")), [
            "north to ana: Summary of 3.",
          ]);
          assertEquals(
            said.filter((m) => m.endsWith("(silent)") && m.includes("to north")).length,
            {
              1: 1,
              3: 3,
            }[silent.length],
          );
        },
      );
    }
  }
}

each(
  "a turn a reply woke may end with no words: nothing's posted, and nobody's woken",
  async (make) => {
    const say = inOrder("north", "west");
    const { said, turns, messages } = await asked(await make(), {
      north: async ({ last }) =>
        last === "ana: go"
          ? [{ to: "west", text: "Fix it.", mode: "notify" }]
          : last.startsWith("Sent")
          ? await say("north", "West is on it.")
          : "",
      west: () => say("west", "Fixed."),
    });
    assertEquals(said, [
      "ana to north: go",
      "north to west: Fix it.",
      "north to ana: West is on it.",
      "west to north: Fixed.",
    ]);
    assertEquals(turns, ["north", "west", "north"]);
    // On the record, for North's next turns: over, with what it read.
    const last = messages.at(-1)!;
    assertEquals([last.from, last.to, last.silent, last.private, last.took?.length], [
      "north",
      [],
      true,
      true,
      1,
    ]);
  },
);

each(
  "agents who tell each other there's nothing more stop when they may say nothing",
  async (make) => {
    let thanks = 0;
    const { said, turns } = await asked(await make(), {
      north: ({ last }) =>
        last === "ana: go"
          ? [{ to: ["west", "south"], text: "Do your parts.", mode: "notify" }]
          : last.startsWith("Sent")
          ? "Working on it."
          : last.includes("Done")
          ? [{ to: ["west", "south"], text: "Nothing more from me.", mode: "notify" }]
          : "",
      west: ({ last }) => last.includes("Nothing more") ? (thanks++, "") : "Done.",
      south: ({ last }) => last.includes("Nothing more") ? (thanks++, "") : "Done.",
    });
    // Each word of North's comes back once, with nothing, and it ends there.
    assert(thanks >= 1);
    assert(turns.length < 30, turns.join());
    assert(said.some((m) => m.endsWith("to north: (silent)")), said.join("\n"));
  },
);

each(
  "an agent may ask whoever asked it, from a subthread, and goes on with the answer",
  async (make) => {
    const { said } = await asked(await make(), {
      north: ({ last, all }) =>
        last === "ana: go"
          ? [{ to: ["west", "south"], text: "Plan it.", mode: "notify", in: "subthread" }]
          : last.startsWith("Sent")
          ? "They're on it."
          : all.includes("Which city?") && !all.includes("Lisbon.")
          ? "Lisbon."
          : all.includes("Plan for Lisbon.") && all.includes("Budget done.")
          ? "Both are in."
          : "",
      west: ({ last, all }) =>
        last.includes("Plan it.")
          ? [{ to: "north", text: "Which city?" }]
          : `Plan for ${all.includes("Lisbon.") ? "Lisbon." : "nowhere"}`,
      south: () => "Budget done.",
    });
    // North answers where it was asked, in the subthread; West's plan comes home; Ana hears of both.
    assert(said.includes("west to north: Which city?"), said.join("\n"));
    assert(said.includes("north to west: Lisbon."), said.join("\n"));
    assert(said.includes("west to north: Plan for Lisbon."), said.join("\n"));
    assertEquals(said.filter((m) => m.endsWith("to ana: Both are in.")).length, 1);
  },
);

each(
  "an agent answers whoever asked it once: what comes back later is its own to act on",
  async (make) => {
    const scouted = Promise.withResolvers<void>();
    const { said, turns, messages } = await asked(await make(), {
      lead: ({ last }) =>
        last === "ana: go"
          ? [{ to: "helper", text: "Check it." }]
          : last.includes("Changed")
          ? "I'll tell Ana."
          : (scouted.resolve(), "It holds."),
      helper: ({ last }) =>
        last.includes("Check it.")
          ? [{ to: "scout", text: "Look closer.", mode: "notify" }]
          : last.startsWith("Sent to scout")
          ? "Looks fine so far."
          : last.includes("A crack.")
          ? [{ to: "lead", text: "Changed: there's a crack.", mode: "notify" }]
          : last.startsWith("Sent to lead")
          ? "Told the lead."
          : "",
      scout: async () => (await scouted.promise, "A crack."),
    });
    // Its answer, given once, and what it wrote later. What it says beside, it says where it works.
    assertEquals(said.filter((m) => m.startsWith("helper to lead")), [
      "helper to lead: Looks fine so far.",
      "helper to lead: Changed: there's a crack.",
    ]);
    assertEquals(said.filter((m) => m.startsWith("lead to ana")), ["lead to ana: It holds."]);
    assertEquals(turns.slice(0, 5), ["lead", "helper", "scout", "helper", "lead"]);
    // It was told that the lead reads nothing of such a turn; nobody else was.
    assertEquals(
      [
        ...new Set(
          messages.filter((m) => m.told?.some((t) => t.text.startsWith(WOKEN))).map((m) => m.from),
        ),
      ],
      ["helper"],
    );
  },
);

each("what's waited on ends with nothing to say: its asker is told, and goes on", async (make) => {
  let heard = "";
  const { said } = await asked(await make(), {
    lead: ({ last }) =>
      last === "ana: go"
        ? [{ to: "helper", text: "Anything to add?" }]
        : (heard = last, "No more."),
    helper: () => "",
  });
  assertMatch(heard, /^helper: \(ended with nothing to say\)$/);
  assertEquals(said.at(-1), "lead to ana: No more.");
});
