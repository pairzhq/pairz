/**
 * An agent works for whoever's message started its turn, in any space
 * (Vinicius, 22 Dec 2026). Working for Ana in Launch, it reads her Personal
 * space too: what she asks of hers there, it answers with no yes to ask, and
 * what comes from there is marked as hers, for the agent to say in the
 * shared chat only as her request needs. Working for Bob, nothing of Ana's
 * Personal space reaches it.
 */
import { assert, assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../../chat/mod.ts";
import { memory } from "../../memory/mod.ts";
import { spaces } from "../mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { join } from "./join.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Make = () => Store | Promise<Store>;
const stores: Record<string, Make> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};
const each = (name: string, fn: (make: Make) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };

/** The note before what's from the asker's Personal space, as the agent reads it elsewhere. */
const NOTE = /personal memories \(from \w+'s Personal space, which only \w+ sees\): use them for/;

async function start(make: Make) {
  const sent: LlmMessage[][] = [];
  /** "remember x" remembers it (about the asker); "recall x [in space]" recalls and answers it. */
  const scripted: LlmAdapter = {
    async *generate({ messages }) {
      sent.push(messages);
      const last = messages.findLast((m) => !("text" in m && m.text?.startsWith("<context")))!;
      const said = "text" in last ? last.text ?? "" : "";
      if (last.role === "tool") return yield { type: "text", text: `Recalled: ${said}` };
      const what = /(remember|recall) (.+?)(?: in (\S+))?$/.exec(said);
      if (what?.[1] === "remember") {
        return yield {
          type: "tool_call",
          call: { id: "m", name: "remember", input: { text: what[2], core: true } },
        };
      }
      if (what?.[1] === "recall") {
        return yield {
          type: "tool_call",
          call: {
            id: "r",
            name: "recall",
            input: { query: what[2], ...(what[3] ? { in: what[3] } : {}) },
          },
        };
      }
      yield { type: "text", text: "ok" };
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      shared: { thread: {}, message: { drew: true }, memory: {} },
      memory: { embedder: "hash/words" },
      provider: { s: { adapter: "s" } },
      agents: { lead: { instructions: "Hi.", model: "s/lead", default: true } },
    },
    adapters: { llm: { s: scripted } },
  });
  const runtime = await createRuntime({
    store: await make(),
    features: [models, chat, memory, spaces, identity, contacts, app],
  });
  const say = async (actor: Actor, text: string, where: { in?: string; thread?: string }) => {
    const { thread } = await runtime.call<{ thread: string }>("chat.send", { text, ...where }, {
      actor,
    });
    await runtime.idle();
    return thread;
  };
  const texts = async (actor: Actor, thread: string) =>
    (await runtime.query<Message[]>("message.history", { thread }, { actor }))
      .filter((m) => !m.private).map((m) => m.text ?? "");
  /** Everything the agent was told on its last call: what's said, contexts, tool results. */
  const told = () => sent.at(-1)!.map((m) => "text" in m ? m.text ?? "" : "").join("\n");
  await runtime.call("space.create", { id: "launch", name: "Launch" }, { actor: ana });
  await join(runtime, "launch", bob, "editor", ana);
  const { space: personal } = await runtime.call<{ space: string }>("space.personal", {}, {
    actor: ana,
  });
  // In her Personal space, which only she sees: her passport, and a plan of hers.
  const mine = await say(ana, "remember Ana's passport number is X123", { in: personal });
  await say(ana, "remember Ana plans a surprise party for Bob in March", { thread: mine });
  return { runtime, say, texts, told, personal, sent };
}

each(
  "Ana asks in Launch for something of her Personal space: she gets it, with no yes to give, and it comes marked as hers",
  async (make) => {
    const { runtime, say, texts, told } = await start(make);
    try {
      const launch = await say(ana, "recall passport number", { in: "launch" });
      // What the recall gave the agent says whose it is, and how to use it.
      const result = told();
      assert(NOTE.test(result), result);
      assert(result.includes("passport number is X123"), result);
      // Its answer went into Launch: nothing waits on a yes, and Bob reads it as she asked.
      const said = await texts(bob, launch);
      assert(said.at(-1)?.includes("X123"), JSON.stringify(said));
      const asks = await runtime.query<unknown[]>("approval.pending", {}, { actor: ana })
        .catch(() => []);
      assertEquals(asks, []);
    } finally {
      await runtime.close();
    }
  },
);

each(
  "Bob asks in Launch: nothing of Ana's Personal space reaches his run, by itself or looked for",
  async (make) => {
    const { runtime, say, texts, told, personal } = await start(make);
    try {
      const launch = await say(bob, "what about the passport number", { in: "launch" });
      assert(!told().includes("X123"), told());
      assert(!NOTE.test(told()), told());
      await say(bob, "recall passport number", { thread: launch });
      assert(!told().includes("X123"), told());
      await say(bob, `recall passport number in ${personal}`, { thread: launch });
      assert(!told().includes("X123"), told());
      assert(!(await texts(bob, launch)).some((t) => t.includes("X123")));
    } finally {
      await runtime.close();
    }
  },
);

each(
  "Ana asks something else in Launch: what comes up from her Personal space by itself is marked",
  async (make) => {
    const { runtime, say, told, personal } = await start(make);
    try {
      await say(ana, "who brings food to the surprise party in March?", { in: "launch" });
      const block = told();
      const at = block.indexOf("Ana plans a surprise party");
      assert(at > 0, block);
      // The note comes before what's hers, in the same block.
      const note = block.search(NOTE);
      assert(note > 0 && note < at, block);
      // In her Personal space, it's all hers: no note.
      await say(ana, "who brings food to the surprise party in March?", { in: personal });
      assert(told().includes("Ana plans a surprise party"), told());
      assert(!NOTE.test(told()), told());
    } finally {
      await runtime.close();
    }
  },
);
