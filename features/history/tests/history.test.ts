/**
 * Summarized chat history: every shared message gets a line as it leaves the
 * tail, and every agent's step a line of that agent's own; pairs merge up a
 * tree, the tail and the outline shrink in batches, the newest message stays
 * whole, and zoom opens any line back to the message or the step. While the
 * org can't spend, messages stay whole, and they're summarized once when it
 * can. A scripted summarizer makes every line predictable.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { createRuntime, defineAction, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Prompt, tool } from "../../chat/mod.ts";
import { history, type Summary } from "../mod.ts";
import { env, tempFile, temporary, test } from "../../../testing/mod.ts";
import { attached } from "../../chat/tests/fixtures/files.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  ...(POSTGRES
    ? {
      postgres: () =>
        temporary(postgresStore({ url: POSTGRES, schema: `h_${crypto.randomUUID().slice(0, 8)}` })),
    }
    : {}),
};
const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) {
    test(`${store}: ${name}`, () => fn(make));
  }
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";
/** What a fetch finds: long enough that its step's line needs the summarizer. */
const FOUND = `found ${"y".repeat(400)}`;
/** A step's line, as the scripted summarizer writes it: longer than a line, so pairs merge. */
const stepLine = (n: number | string) => `T${n} ${"z".repeat(30)}`;

/** What the org has left, in summarizer calls: none, until a test says so. */
type Purse = { calls: number };

async function start(make: () => Store | Promise<Store>, purse?: Purse) {
  const summarizer: string[] = [];
  const failed: unknown[] = [];
  const turns: LlmMessage[][] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages }) {
      const last = text(messages.at(-1)!);
      if (connection.model === "cheap") {
        summarizer.push(last.split("\n")[0]);
        const compress = last.match(/compress message (\d+)/);
        const step = last.match(/compress step (\d+)/);
        const merge = last.match(/merge lines (\S+) and (\S+),/);
        yield {
          type: "text",
          text: compress
            ? `S${compress[1]}`
            : step
            ? stepLine(step[1])
            : `M(${merge![1]},${merge![2]})`,
        };
        return;
      }
      turns.push(messages);
      const zoom = (id: number | string, n: number) =>
        ({
          type: "tool_call",
          call: { id: `z${turns.length}`, name: "zoom", input: { id, n } },
        }) as const;
      if (last.includes("zoom pair")) yield zoom(0, 2);
      else if (last.includes("zoom one")) yield zoom(0, 1);
      else if (last.includes("zoom step")) yield zoom("s0", 1);
      else if (last.includes("task")) {
        yield { type: "tool_call", call: { id: `f${turns.length}`, name: "fetch", input: {} } };
      } else yield { type: "text", text: "ok" };
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { script: { adapter: "script" } },
      agents: {
        agent: { instructions: "Help.", model: "script/main", tools: ["fetch"] },
        other: { instructions: "Help too.", model: "script/main" },
      },
      tools: { fetch: tool({ description: "Fetches.", run: () => FOUND }) },
      // The tail in estimated tokens: a long message from ana is 15, the agent's "ok" 3.
      history: { summarizer: "script/cheap", line: 40, tail: [25, 50], outline: [60, 120] },
      ...(purse ? { spending: { check: "test.check" } } : {}),
    },
    adapters: { llm: { script } },
    actions: {
      // Only the summaries wait: the agent's own calls are on a person's plan, say.
      "test.check": defineAction({
        input: { type: "object" },
        record: false,
        run: (_ctx, { tags }) =>
          (tags as { purpose?: string }).purpose !== "history" || purse!.calls-- > 0
            ? { ok: true }
            : { ok: false, why: "credits", message: "Out of credits." },
      }),
      // As failed runs left a thread until rc.125: every line a message's own, and no merge made.
      "test.unmerge": defineAction({
        input: { type: "object", properties: { thread: { type: "string" } }, required: ["thread"] },
        run: async (ctx, { thread }) => {
          const { db } = ctx.as();
          await db.collection("summary").deleteMany({ thread, level: { $gt: 0 } });
          const own = await db.collection<Summary>("summary").find({ thread, level: 0 }, {
            sort: { index: 1 },
          });
          await db.collection("outline").updateOne({ _id: thread }, {
            $set: {
              lines: own.map((l) => [0, l.index, l.bytes]),
              bytes: own.reduce((sum, l) => sum + l.bytes + 1, 0),
            },
          });
        },
      }),
    },
    processors: {
      failures: {
        on: ["processor.failed", "processor.retried"],
        run: (_ctx, event) => void failed.push(event.data),
      },
    },
  });
  const runtime = await createRuntime({
    store: await make(),
    features: [models, chat, history, app],
  });
  let thread: string | undefined;
  const say = async (words: string, files?: Parameters<typeof attached>[1], to?: string) => {
    thread = (await runtime.call<{ thread: string }>("chat.send", {
      thread,
      text: words,
      from: "ana",
      ...(to ? { to: [to] } : {}),
      // Each uploaded first, then sent by id.
      ...(files ? { files: await attached(runtime, files) } : {}),
    })).thread;
    await runtime.idle();
  };
  const prompt = (agent = "agent") => runtime.query<Prompt>("thread.prompt", { thread, agent });
  return { runtime, summarizer, turns, say, prompt, failed, thread: () => thread! };
}

// Each exchange: ana's message (long: the summarizer writes its line) and the agent's "ok".
const long = (n: number) => `message number ${n} is long enough to need a summary line`;

each("lines, merges and a tail that shrinks in batches; the newest stays whole", async (make) => {
  const { runtime, summarizer, say, prompt, thread } = await start(make);
  // Within the tail (50 tokens), nothing is summarized.
  for (let n = 0; n < 2; n++) await say(long(n));
  assertEquals(summarizer, []);
  for (let n = 2; n < 4; n++) await say(long(n));
  // The 5th message took the tail past 50 tokens: the 3 oldest left it, each with its line. Long
  // ones were compressed; short ones and short pairs needed no call.
  assertEquals(summarizer.filter((s) => s.includes("compress")).length, 2);
  assert(summarizer.every((s) => !s.includes("merge lines 0+1")), "short pairs are joined");
  const nodes = await runtime.query<Summary[]>("summary.of", { thread: thread() });
  assertEquals(nodes.filter((s) => s.level === 0).map((s) => s.text), [
    "S0",
    "agent → ana: ok",
    "S2",
  ]);
  assertEquals(nodes.find((s) => s.level === 1 && s.index === 0)?.text, "S0\nagent → ana: ok");
  // 8 messages: the tail passed 50 tokens, and the oldest became lines.
  const p = await prompt();
  const [summaryBlock, ...whole] = p.history;
  assertStringIncludes(text(summaryBlock), "<chat>\n0+1|S0\n1+1|agent → ana: ok");
  assertEquals(text(whole.at(-1)!), "ok");
  assertEquals(text(whole.at(-2)!), `ana: ${long(3)}`);
  assert(p.tools.some((t) => t.name === "zoom"), "zoom is offered once history is summarized");
  await runtime.close();
});

each("the outline merges its most due pairs when it outgrows its budget", async (make) => {
  const { runtime, summarizer, say, prompt } = await start(make);
  for (let n = 0; n < 12; n++) await say(long(n));
  const block = text((await prompt()).history[0]);
  const lines = block.split("\n").filter((line) => /^\d+\+\d+\|/.test(line));
  // Old lines cover several messages now, recent ones fewer.
  const spans = lines.map((line) => Number(line.split("+")[1].split("|")[0]));
  assert(spans[0] > 1, `the oldest line covers more than one message: ${lines.join(" / ")}`);
  assert(spans[0] >= spans.at(-1)!, "coarse first, fine last");
  assert(summarizer.some((s) => s.includes("merge lines")), "long pairs are merged by the model");
  await runtime.close();
});

each("zoom opens a line into the two it was made from, and a message whole", async (make) => {
  const { runtime, turns, say } = await start(make);
  for (let n = 0; n < 4; n++) await say(long(n));
  await say("zoom pair");
  assertEquals(text(turns.at(-1)!.at(-1)!), "0+1|S0\n1+1|agent → ana: ok");
  await say("zoom one");
  // As the agent is sent it.
  assertEquals(text(turns.at(-1)!.at(-1)!), `0+1|ana: ${long(0)}`);
  await runtime.close();
});

each(
  "a message's files are named in its line, and zoom brings a text file back whole",
  async (make) => {
    const { runtime, turns, say, thread } = await start(make);
    const notes = { name: "notes.txt", type: "text/plain", data: btoa("Ship on Friday.") };
    await say("here", [notes]);
    for (let n = 1; n < 6; n++) await say(long(n));
    // Short, it's its own line: the file named.
    const lines = await runtime.query<Summary[]>("summary.of", { thread: thread() });
    assertEquals(
      lines.find((s) => s.level === 0 && s.index === 0)!.text,
      "ana → agent: here [file notes.txt]",
    );
    await say("zoom one");
    const opened = text(turns.at(-1)!.at(-1)!);
    assertStringIncludes(opened, "0+1|ana: here");
    assertStringIncludes(opened, "Ship on Friday.");
    await runtime.close();
  },
);

each("an agent's steps leave as lines only it is sent, and zoom opens one whole", async (make) => {
  const { runtime, summarizer, turns, say, prompt, thread } = await start(make);
  try {
    // Each task: ana's request, the agent's fetch (a step), its "ok".
    for (let n = 0; n < 3; n++) await say(`task ${n}`);
    const nodes = await runtime.query<Summary[]>("summary.of", { thread: thread() });
    const steps = nodes.filter((s) => s.agent === "agent" && s.level === 0);
    assertEquals(steps[0]?.text, stepLine(0));
    const asked = summarizer.find((s) => s.startsWith("Compaction: compress step 0"));
    assert(asked, "the step was compressed");
    // Its line among the thread's, by when it was written: after the request, before the answer.
    const block = text((await prompt()).history[0]);
    assertStringIncludes(
      block,
      `0+1|ana → agent: task 0\ns0+1|${stepLine(0)}\n1+1|agent → ana: ok`,
    );
    // Another agent here is sent the thread's lines, never the agent's steps.
    const theirs = text((await prompt("other")).history[0]);
    assertStringIncludes(theirs, "0+1|ana → agent: task 0\n1+1|agent → ana: ok");
    assert(!theirs.includes("s0+1"), "not another agent's steps");
    // zoom("s0", 1): the step whole, its call and what it returned.
    await say("zoom step");
    assertEquals(text(turns.at(-1)!.at(-1)!), `s0+1|fetch({}) → ${FOUND}`);
    // Another agent can't open it.
    await say("zoom step", undefined, "other");
    assertEquals(text(turns.at(-1)!.at(-1)!), "Error: no message s0 here.");
  } finally {
    await runtime.close();
  }
});

each("an agent's step lines merge in pairs, and its outline keeps within budget", async (make) => {
  const { runtime, summarizer, say, prompt } = await start(make);
  try {
    for (let n = 0; n < 12; n++) await say(`task ${n}`);
    assert(summarizer.some((s) => s.includes("merge lines s0+1 and s1+1")), "pairs merge");
    const block = text((await prompt()).history[0]);
    const lines = block.split("\n").filter((line) => /^s\d+\+\d+\|/.test(line));
    const spans = lines.map((line) => Number(line.split("+")[1].split("|")[0]));
    assert(spans[0] > 1, `the oldest covers more than one step: ${lines.join(" / ")}`);
    assert(spans[0] >= spans.at(-1)!, "coarse first, fine last");
    const bytes = lines.reduce((sum, line) => sum + line.length - line.indexOf("|"), 0);
    assert(bytes <= 120 + 40, `${bytes} bytes of step lines`);
  } finally {
    await runtime.close();
  }
});

each("an erased chat's summaries go with it", async (make) => {
  const { runtime, say, thread } = await start(make);
  // Closed even when it fails: an open runtime keeps Node's test file from ever exiting.
  try {
    for (let n = 0; n < 6; n++) await say(long(n));
    assert((await runtime.query<Summary[]>("summary.of", { thread: thread() })).length > 0);
    await runtime.call("chat.erase", { thread: thread() });
    await runtime.idle();
    assertEquals(await runtime.query<Summary[]>("summary.of", { thread: thread() }), []);
    assertEquals(await runtime.query("message.history", { thread: thread() }), []);
  } finally {
    await runtime.close();
  }
});

/** The messages a prompt has whole, and what it says before them. */
const parts = (history: LlmMessage[]) => {
  const at = history.findIndex((m) => text(m).startsWith("ana") || text(m) === "ok");
  return { before: history.slice(0, at).map(text), whole: history.slice(at).map(text) };
};

each(
  "while the org can't spend nothing is summarized: messages stay whole, as many as fit",
  async (make) => {
    const purse = { calls: 0 };
    const { runtime, summarizer, say, prompt, failed, thread } = await start(make, purse);
    try {
      // Each exchange is 18 tokens: the 4th passes the tail's maximum (50), the 6th twice that.
      for (let n = 0; n < 5; n++) await say(long(n));
      let { before, whole } = parts((await prompt()).history);
      assertEquals([before, whole.length], [[], 10], "past the maximum, whole all the same");
      for (let n = 5; n < 12; n++) await say(long(n));
      ({ before, whole } = parts((await prompt()).history));
      assertEquals(before.length, 1);
      const [, left] = before[0].match(/^\[(\d+) earlier messages aren't shown here/)!;
      assertEquals(Number(left) + whole.length, 24, "it says how many it leaves out");
      assert(whole.length >= 4 && whole.length <= 12, `${whole.length} sent`);
      assertEquals(whole.at(-1), "ok");
      assertEquals([summarizer.length, failed.length], [0, 0], "nothing asked, nothing failed");
      assertEquals(await runtime.query<Summary[]>("summary.of", { thread: thread() }), []);

      // Paid: the next message has all that waited summarized, each line written once.
      purse.calls = Infinity;
      await say(long(12));
      ({ before, whole } = parts((await prompt()).history));
      assertStringIncludes(before.join(), "<chat>");
      assert(!before.join().includes("shown here"), "nothing left out");
      assert(whole.length <= 8, `${whole.length} whole`);
      const lines = await runtime.query<Summary[]>("summary.of", { thread: thread() });
      assertEquals(lines.filter((l) => l.level === 0).length + whole.length, 26);
      assert(summarizer.length > 8);
      assertEquals(new Set(summarizer).size, summarizer.length, "no line asked for twice");
      // And it's over: what follows costs what it would have.
      const asked = summarizer.length;
      await say("short");
      assertEquals(summarizer.length, asked);
      assertEquals(failed, []);
    } finally {
      await runtime.close();
    }
  },
);

each("credit that runs out halfway: the lines it paid for aren't asked for again", async (make) => {
  const purse = { calls: 0 };
  const { runtime, summarizer, say, prompt, failed, thread } = await start(make, purse);
  try {
    for (let n = 0; n < 8; n++) await say(`task ${n}: ${long(n)}`);
    // Enough for some of them, twice, then for the rest: messages and steps alike.
    for (const calls of [3, 4, Infinity]) {
      purse.calls = calls;
      const before = summarizer.length;
      await say("go on");
      if (calls < Infinity) assertEquals(summarizer.length - before, calls);
    }
    assertEquals(new Set(summarizer).size, summarizer.length, "no line asked for twice");
    assertEquals(failed, []);
    const lines = await runtime.query<Summary[]>("summary.of", { thread: thread() });
    assert(lines.some((l) => l.agent === "agent" && l.level === 0), "its steps too");
    assertStringIncludes(text((await prompt()).history[0]), "<chat>");
  } finally {
    await runtime.close();
  }
});

each(
  "a merge a failed run never got to is made when it's due, so the outline still fits",
  async (make) => {
    const purse = { calls: 0 };
    const { runtime, summarizer, say, prompt, failed } = await start(make, purse);
    try {
      // Each message's credit covers one call: its line, but rarely the merge that line completes.
      for (let n = 0; n < 24; n++) {
        purse.calls = 1;
        await say(long(n));
      }
      purse.calls = Infinity;
      for (let n = 24; n < 30; n++) await say(long(n));
      const lines = text((await prompt()).history[0]).split("\n").filter((l) =>
        /^\d+\+\d+\|/.test(l)
      );
      const spans = lines.map((line) => Number(line.split("+")[1].split("|")[0]));
      const bytes = lines.reduce((sum, line) => sum + line.length - line.indexOf("|"), 0);
      assert(bytes <= 120 + 40, `${bytes} bytes: ${lines.join(" / ")}`);
      assert(spans[0] >= 16, `the oldest is the coarsest: ${lines.join(" / ")}`);
      assertEquals(spans.at(-1), 1, "the newest is still a message's own");
      assertEquals(new Set(summarizer).size, summarizer.length, "no line asked for twice");
      assertEquals(failed, []);
    } finally {
      await runtime.close();
    }
  },
);

each(
  "an outline left past its maximum mends as the next cut does, not between two",
  async (make) => {
    const { runtime, say, prompt, thread } = await start(make);
    try {
      for (let n = 0; n < 12; n++) await say(long(n));
      await runtime.call("test.unmerge", { thread: thread() });
      const outline = async () => text((await prompt()).history[0]);
      const before = await outline();
      assert(before.length > 200, before);
      // A few tokens: within the tail, what a prompt starts with stays as it was sent.
      await say("hm");
      assertEquals(await outline(), before);
      for (let n = 12; n < 15; n++) await say(long(n));
      const now = await outline();
      assert(now.length < before.length, now);
      assert(/\n0\+([4-9]|\d\d)\|/.test(now), `the oldest got coarser: ${now}`);
    } finally {
      await runtime.close();
    }
  },
);
