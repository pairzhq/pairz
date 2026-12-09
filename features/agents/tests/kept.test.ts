/**
 * A tool's result is kept small where it's saved (`kept`, in `runTool`): a
 * browser's screenshots (Patricia's: 1.7 MB and 7.3 MB, as data URLs) become
 * the conversation's files, a long result keeps its start with the whole of it
 * a file, and the model still sees the images, after the results. What was
 * saved before is kept small once (`chat.keep`).
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, createRuntime, defineAction, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type FileAbout, type Message, type Step } from "../chat/mod.ts";
import { RESULTS } from "../chat/shared/kept.ts";
import { test } from "../../../testing/mod.ts";

/** A PNG's first bytes, then filler: base64 of about `bytes`. */
const png = (bytes: number) => "iVBORw0KGgo" + "A".repeat(Math.ceil(bytes * 4 / 3) - 11);
const SMALL = png(1_740_000); // Patricia's first screenshot
const HUGE = png(7_300_000); // and her largest
const LONG = "row of a long page\n".repeat(4_000); // ~76k characters

type Call = { name: string; input: Record<string, unknown> };

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

/** What rc.89 left, written as it wrote it: by trusted code. */
const seed = defineFeature({
  name: "seed",
  actions: {
    "test.seed": defineAction({
      input: { type: "object" },
      run: (ctx, input: { message: Record<string, unknown> }) =>
        ctx.as().db.collection("message").insertOne(input.message),
    }),
  },
});

async function start(script: (turn: number, messages: LlmMessage[]) => string | Call[]) {
  const seen: LlmMessage[][] = [];
  const scripted: LlmAdapter = {
    // It can send images, as Gemini's and Anthropic's adapters can.
    media: ["image"],
    async *generate({ messages }) {
      const turn = seen.length;
      seen.push(messages);
      const move = script(turn, messages);
      if (typeof move === "string") return yield { type: "text", text: move };
      for (const [i, call] of move.entries()) {
        yield { type: "tool_call", call: { id: `c${turn}.${i}`, ...call } };
      }
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { script: { adapter: "script" } },
      agents: {
        north: {
          instructions: "Look at pages.",
          // A model that reads images, as Gemini's and Claude's do.
          model: { model: "script/north", input: ["image"] },
          tools: ["screenshot", "page_text"],
          default: true,
        },
      },
      tools: {
        screenshot: {
          description: "A page's screenshot",
          annotations: { readOnly: true },
          run: ({ big }: Record<string, unknown>) => ({
            mime: "image/png",
            dataUrl: `data:image/png;base64,${big ? HUGE : SMALL}`,
          }),
        },
        page_text: { description: "A page's text", run: () => LONG },
      },
    },
    adapters: { llm: { script: scripted } },
  });
  const store = memoryStore();
  const runtime = await createRuntime({ store, features: [models, chat, app, seed] });
  const ask = async (text: string) => {
    const { thread } = await runtime.call<{ thread: string }>("chat.send", { text, from: "ana" });
    await runtime.idle();
    const messages = await runtime.query<Message[]>("message.history", { thread });
    return { thread, steps: messages.flatMap((m) => (m.toolCalls ?? []) as Step[]) };
  };
  return { runtime, store, seen, ask };
}

test("a screenshot is kept as the conversation's file; the model sees it as an image", async () => {
  const { runtime, seen, ask } = await start((turn) =>
    turn === 0
      ? [{ name: "screenshot", input: {} }, { name: "screenshot", input: { big: true } }]
      : "Looks good."
  );
  const { thread, steps } = await ask("How does the page look?");
  const [shot, huge] = steps.map((s) => s.output);
  // Kept small: a line naming the file, never the base64.
  assert(shot.length < 300, shot);
  assert(huge.length < 300, huge);
  assertStringIncludes(shot, "image/png, 1.7 MB, id ");
  assertStringIncludes(huge, "image/png, 7.3 MB, id ");
  const id = /id ([^\]\s]+)\]/.exec(shot)![1];
  assert(id.startsWith(`${thread}:file.`));
  const file = await runtime.query<FileAbout>("file.about", { id });
  assertEquals([file.thread, file.type, file.private], [thread, "image/png", true]);
  // The model, after the results: the first as an image, the huge one named as too large.
  const after = seen[1];
  const shown = after.find((m) => m.role === "user" && m.files?.length) as
    | Extract<LlmMessage, { role: "user" }>
    | undefined;
  assertEquals(shown?.files?.map((f) => [f.type, f.data.length]), [["image/png", SMALL.length]]);
  assertStringIncludes(JSON.stringify(after), "isn't shown: it's too large (7.3 MB)");
  // No call carried the base64 as text.
  for (const messages of seen) {
    for (const m of messages) assert(!(m.text ?? "").includes("A".repeat(1_000)));
  }
  await runtime.close();
});

test("a long result keeps its start; read_tool_result reads on from its file", async () => {
  const { runtime, seen, ask } = await start((turn) =>
    turn === 0
      ? [{ name: "page_text", input: {} }]
      : turn === 1
      ? [{ name: "read_tool_result", input: { call: "c0.0", offset: RESULTS.chars } }]
      : "Read it all."
  );
  const { steps } = await ask("Read the page");
  const [cut, rest] = steps.map((s) => s.output);
  assert(cut.length < RESULTS.chars + 400);
  assertStringIncludes(cut, `[Cut: this result is ${LONG.length} characters, in file `);
  assertStringIncludes(rest, `[Characters ${RESULTS.chars} to `);
  assertStringIncludes(rest, LONG.slice(RESULTS.chars, RESULTS.chars + 200));
  assertEquals(seen.length, 3);
  await runtime.close();
});

test("chat.keep keeps results saved before small, once", async () => {
  const { runtime, store, ask } = await start(() => "ok");
  const { thread } = await ask("Hi");
  // A step as rc.89 saved it: the screenshot's base64 in its output.
  const old = JSON.stringify({ dataUrl: `data:image/png;base64,${SMALL}` });
  await runtime.call("test.seed", {
    message: {
      _id: `${thread}:old`,
      thread,
      from: "north",
      to: [],
      private: true,
      toolCalls: [{ id: "c9", name: "screenshot", input: {}, output: old }],
      at: new Date().toISOString(),
    },
  });
  const dry = await runtime.call<{ steps: number; results: number }>(
    "chat.keep",
    { dryRun: true },
    {
      actor: maintainer,
    },
  );
  assertEquals([dry.steps, dry.results], [1, 1]);
  const done = await runtime.call<{ steps: number }>("chat.keep", {}, { actor: maintainer });
  assertEquals(done.steps, 1);
  const [step] = ((await store.findOne("message", { _id: `${thread}:old` })) as Message)
    .toolCalls as Step[];
  assert(step.output.length < 300, step.output);
  assertStringIncludes(step.output, "image/png, 1.7 MB, id ");
  // Again: nothing left to do.
  assertEquals(
    (await runtime.call<{ steps: number }>("chat.keep", {}, { actor: maintainer })).steps,
    0,
  );
  await runtime.close();
});
