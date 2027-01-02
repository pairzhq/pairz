/**
 * A conversation whose summaries fell behind, for hours and whatever the
 * cause (no credit, a summarizer that fails, a release that lost some): its
 * agents still answer, a prompt stays within its budget, and no read carries
 * more than one answer from the owner may (16 MiB). Once they can be written,
 * every message has its line, once, in order.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
  failure,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Prompt, tool } from "../../chat/mod.ts";
import { history, type Summary } from "../mod.ts";
import type { Outline } from "../collections/outline.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";
/** What each call returns: a step makes `CALLS` of them, about 1 MB. */
const PART = "y".repeat(31_000);
const CALLS = 32;

type Mode = "ok" | "credits" | "broken";

/** An agent that looks something up (one heavy step) for each "task", on a person's plan, say. */
async function start(store: Store, calls = CALLS) {
  const mode: { now: Mode } = { now: "ok" };
  const asked: string[] = [];
  const failed: { processor?: string }[] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages }) {
      const last = text(messages.at(-1)!);
      if (connection.model === "cheap") {
        if (mode.now === "broken") throw failure("provider", "The summarizer is down");
        asked.push(last.split("\n")[0]);
        const of = last.match(/compress (\w+ \d+)|merge lines (\S+) and (\S+),/)!;
        yield { type: "text", text: `S(${of[1] ?? `${of[2]},${of[3]}`})` };
      } else if (last.includes("task")) {
        for (let n = 0; n < calls; n++) {
          yield { type: "tool_call", call: { id: `f${n}`, name: "fetch", input: {} } };
        }
      } else yield { type: "text", text: "ok" };
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { script: { adapter: "script", retry: 0 } },
      agents: { agent: { instructions: "Help.", model: "script/main", tools: ["fetch"] } },
      tools: { fetch: tool({ description: "Fetches.", run: () => PART }) },
      history: { summarizer: "script/cheap", tail: [8_000, 24_000] },
      spending: { check: "test.check" },
    },
    adapters: { llm: { script } },
    actions: {
      "test.check": defineAction({
        input: { type: "object" },
        record: false,
        run: (_ctx, { tags }) =>
          (tags as { purpose?: string }).purpose !== "history" || mode.now !== "credits"
            ? { ok: true }
            : { ok: false, why: "credits", message: "Out of credits." },
      }),
      "test.outline": defineAction({
        input: { type: "object" },
        record: false,
        run: async (ctx, { outline }) => {
          const { _id, ...rest } = outline as Outline;
          await ctx.as().db.collection("outline").replaceOne({ _id }, rest);
        },
      }),
    },
    processors: {
      failures: { on: "processor.failed", run: (_ctx, event) => void failed.push(event.data) },
    },
  });
  const runtime = await createRuntime({ store, features: [models, chat, history, app] });
  let thread: string | undefined;
  /** What the agent answers. */
  const say = async (words: string) => {
    thread = (await runtime.call<{ thread: string }>("chat.send", {
      thread,
      text: words,
      from: "ana",
    })).thread;
    await runtime.idle();
    const said = { thread, from: "agent", private: { $ne: true } };
    const [answer] = await store.find("message", said, { sort: { at: -1 }, limit: 1 });
    return answer?.text;
  };
  return {
    runtime,
    mode,
    failed,
    say,
    thread: () => thread!,
    prompt: () => runtime.query<Prompt>("thread.prompt", { thread, agent: "agent" }),
    outline: async () => (await store.findOne("outline", { _id: thread! })) as unknown as Outline,
    /** Every message has its line or is in the tail, in order, none twice. */
    async whole() {
      const outline = (await store.findOne("outline", { _id: thread! })) as unknown as Outline;
      const messages = await store.find("message", { thread }, { sort: { at: 1 } });
      const lines = (await store.find("summary", { thread, level: 0 })) as unknown as Summary[];
      for (const own of [false, true]) {
        const mine = messages.filter((m) => (m.private === true) === own).map((m) => m._id);
        const lined = lines.filter((l) => !!l.agent === own).sort((a, b) => a.index - b.index);
        const tail = (outline.tailIds ?? []).filter((_, i) => outline.tailSteps?.[i] === own);
        assertEquals([...lined.map((l) => l.message), ...tail], mine);
      }
      assertEquals(outline.waiting, undefined);
      assertEquals(new Set(asked).size, asked.length, "no line asked for twice");
    },
  };
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

for (const [name, make] of Object.entries(stores)) {
  // Each failure is tried three times, a second or so: once is enough.
  for (const cause of name === "memory" ? ["credits", "broken"] as const : ["credits"] as const) {
    test(`${name}: summaries that stop (${cause}) never stop agents, and catch up`, async () => {
      const { runtime, mode, failed, say, prompt, outline, whole } = await start(await make());
      try {
        mode.now = cause;
        // 40 MB of steps, or 20.
        const tasks = cause === "broken" ? 20 : 40;
        for (let n = 0; n < tasks; n++) assertEquals(await say(`task ${n}`), "ok");
        const { history } = await prompt();
        // The newest four shared messages stay whole, with the two steps among them.
        assertEquals(history.filter((m) => m.role === "tool").length, 2 * CALLS);
        assertStringIncludes(text(history[0]), "earlier messages aren't shown here");
        // What's kept of it doesn't grow with what waits.
        const { tail, waiting } = await outline();
        assert(tail.length < 30, `${tail.length} in the tail`);
        assertEquals(waiting!.messages + tail.length, tasks * 3);
        assert(cause === "broken" || !failed.length, "waiting for credit isn't a failure");

        mode.now = "ok";
        assertEquals(await say("hello"), "ok");
        await whole();
        assertStringIncludes(text((await prompt()).history[0]), "<chat>");
      } finally {
        await runtime.close();
      }
    });
  }
}

test("a conversation rc.134 left stuck answers the next message, and has every line", async () => {
  const store = memoryStore();
  const { runtime, mode, say, prompt, outline, thread, whole } = await start(store);
  try {
    mode.now = "credits";
    for (let n = 0; n < 40; n++) await say(`task ${n}`);
    // As its runs left it once the steps past the tail were more than a read carries: a tail with
    // all that waits, where prompts start stuck, and what was said since never counted.
    const all = await store.find("message", { thread: thread() }, { sort: { at: 1 } });
    const counted = all.filter((m, i) => i < 30 || m.private === true);
    const { waiting: _, ...rest } = await outline();
    await runtime.call("test.outline", {
      outline: {
        ...rest,
        since: all[0].at,
        tail: counted.map((m) => m.private === true ? 250_000 : 20),
        tailAt: counted.map((m) => m.at),
        tailIds: counted.map((m) => m._id),
        tailSteps: counted.map((m) => m.private === true),
        last: counted.at(-1)!._id,
        waiting: { from: all[3].at, messages: 3 },
      },
    });
    mode.now = "ok";
    assertEquals(await say("hello"), "ok");
    await whole();
    assertStringIncludes(text((await prompt()).history[0]), "<chat>");
  } finally {
    await runtime.close();
  }
});

test("a step whose tools ran long gets its line, though the tail is past its time", async () => {
  const gate = Promise.withResolvers<void>();
  const script: LlmAdapter = {
    async *generate({ connection, messages }) {
      const last = text(messages.at(-1)!);
      if (connection.model === "cheap") {
        yield { type: "text", text: `S(${last.match(/(message|step) \d+/)?.[0] ?? "merge"})` };
      } else if (last.includes("dig")) {
        yield { type: "tool_call", call: { id: "d", name: "dig", input: {} } };
      } else yield { type: "text", text: "ok" };
    },
  };
  const store = memoryStore();
  const agent = { instructions: "Help.", model: "script/main", tools: ["dig"] };
  const runtime = await createRuntime({
    store,
    features: [
      models,
      chat,
      history,
      defineFeature({
        name: "app",
        resources: {
          provider: { script: { adapter: "script" } },
          agents: { digger: agent, other: agent },
          tools: {
            dig: tool({
              description: "Digs.",
              run: async () => (await gate.promise, `gold ${"y".repeat(900)}`),
            }),
          },
          history: { summarizer: "script/cheap", tail: [250, 500] },
        },
        adapters: { llm: { script } },
      }),
    ],
  });
  const long = "lorem ipsum ".repeat(60);
  const say = (input: Record<string, unknown>) =>
    runtime.call<{ thread: string }>("chat.send", { from: "ana", ...input });
  const lines = async (agent: string) =>
    (await store.find("summary", { level: 0, agent }, { sort: { index: 1 } }))
      .map((l) => l.message);
  const until = async (done: () => Promise<boolean>) => {
    while (!await done()) await new Promise((go) => setTimeout(go, 5));
  };
  try {
    const { thread } = await say({ text: "hello", to: ["other"] });
    await runtime.idle();
    await say({ thread, text: "dig", to: ["digger"] });
    // Meanwhile the others talk on, and the digging's time leaves the tail.
    for (let n = 0; n < 6; n++) {
      await say({ thread, text: `${n} ${long}`, to: ["other"] });
      await until(async () =>
        (await store.find("message", { thread, from: "other" })).length === n + 2
      );
    }
    const lined = async () => (await store.findOne("outline", { _id: thread }))?.boundary;
    await until(async () => Number(await lined()) > 3);
    gate.resolve();
    await runtime.idle();
    const [step] = await store.find("message", { thread, from: "digger", private: true });
    assert(step);
    for (let n = 0; n < 6; n++) {
      await say({ thread, text: `${n} ${long}`, to: ["other"] });
      await runtime.idle();
    }
    assertEquals(await lines("digger"), [step._id]);
  } finally {
    await runtime.close();
  }
});

test("messages of one moment, more than one read takes, keep their order", async () => {
  const { runtime, say, thread, whole } = await start(memoryStore(), 1);
  try {
    await say("hello");
    const at = new Date().toISOString();
    await runtime.call("chat.import", {
      thread: thread(),
      messages: Array.from({ length: 450 }, (_, k) => ({
        id: `old-${k}`,
        from: "ana",
        to: ["agent"],
        text: `${k}: ${"lorem ipsum ".repeat(10)}`,
        at,
      })),
    });
    await runtime.idle();
    for (let n = 0; n < 3; n++) assertEquals(await say(`task ${n}`), "ok");
    await whole();
  } finally {
    await runtime.close();
  }
});
