/**
 * A model that runs out of room while thinking: every adapter says how a
 * call stopped (`length` at its output limit), and a call stopped so with
 * nothing written is asked again, with what it thought and told to answer;
 * then an effort lower; then it fails `out_of_room`, and the next model
 * answers. Each call is metered, its usage tagged with how it stopped.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import type { LlmAdapter, LlmChunk, LlmMessage, LlmRequest, ModelUse } from "../mod.ts";
import { anthropic } from "../adapters/llm/anthropic.ts";
import { gemini } from "../adapters/llm/gemini.ts";
import { openaiCompletions } from "../adapters/llm/openai-compatible.ts";
import { openaiResponses } from "../adapters/llm/openai.ts";
import { complete, generate, lowerEffort, OUT_OF_ROOM } from "../shared/generate.ts";
import { serve, test } from "../../../testing/mod.ts";

const sse = (events: unknown[], named = false) =>
  events.map((e) =>
    (named ? `event: ${(e as { type: string }).type}\n` : "") +
    `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`
  ).join("");

/** A provider stand-in answering each request, in turn, with the next of `answers`. */
async function server(answers: (() => Response)[]) {
  const bodies: Record<string, unknown>[] = [];
  const http = await serve(async (request) => {
    bodies.push(JSON.parse(await request.text()));
    return answers[bodies.length - 1]?.() ?? new Response("no more", { status: 500 });
  });
  return { url: http.url, bodies, close: () => http.close() };
}

/** What a call reaches: providers, adapters, and a ledger that keeps every use. */
const reach = (provider: Record<string, Record<string, unknown>>, uses: ModelUse[] = []) => ({
  resources: {
    provider,
    modelUse: { kept: { used: (_: unknown, use: ModelUse) => void uses.push(use) } },
  },
  adapters: { llm: { anthropic, gemini, openai: openaiResponses, p: scriptedAdapter } },
  signal: new AbortController().signal,
});

const ask: LlmMessage[] = [{ role: "user", text: "A hard one." }];

/** What each scripted call is asked, and how it goes, by its model and how many came before. */
let script: (request: LlmRequest, n: number) => LlmChunk[] = () => [];
const scripted: LlmRequest[] = [];
const scriptedAdapter: LlmAdapter = {
  async *generate(request) {
    scripted.push(request);
    yield* script(
      request,
      scripted.filter((r) => r.connection.model === request.connection.model)
        .length,
    );
  },
};

/** A call that thought to its limit and wrote nothing (a thought it can go back with). */
const cutOff = (thought: string): LlmChunk[] => [
  { type: "thinking" },
  { type: "text", text: "\n" },
  { type: "state", state: { data: thought } },
  { type: "stop", reason: "length" },
  { type: "usage", input: 10, output: 100 },
];
const answer = (text: string): LlmChunk[] => [
  { type: "text", text },
  { type: "stop", reason: "end" },
  { type: "usage", input: 10, output: 5 },
];

test("every adapter says how a call stopped: at its output limit, or done", async () => {
  const http = await server([
    // Anthropic, at max_tokens.
    () =>
      new Response(sse([
        { type: "message_start", message: { usage: { input_tokens: 3, output_tokens: 1 } } },
        {
          type: "message_delta",
          delta: { stop_reason: "max_tokens" },
          usage: { output_tokens: 9 },
        },
        { type: "message_stop" },
      ], true)),
    // Gemini, at MAX_TOKENS.
    () =>
      new Response(sse([{
        candidates: [{ content: { parts: [{ text: "x" }] }, finishReason: "MAX_TOKENS" }],
        usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 9 },
      }])),
    // OpenAI's Responses, incomplete at max_output_tokens: its use still counts.
    () =>
      new Response(sse([
        { type: "response.output_text.delta", delta: "x" },
        {
          type: "response.incomplete",
          response: {
            incomplete_details: { reason: "max_output_tokens" },
            usage: { input_tokens: 3, output_tokens: 9 },
          },
        },
      ], true)),
    // Chat Completions, finished at length.
    () =>
      new Response(sse([
        { choices: [{ delta: { content: "x" }, finish_reason: "length" }] },
        { choices: [], usage: { prompt_tokens: 3, completion_tokens: 9 } },
        "[DONE]",
      ])),
    // And Chat Completions done.
    () =>
      new Response(sse([
        { choices: [{ delta: { content: "x" }, finish_reason: "stop" }] },
        "[DONE]",
      ])),
  ]);
  try {
    const request = (model: string) => ({
      connection: { baseURL: http.url, apiKey: "k", model },
      messages: ask,
    });
    const stops = async (adapter: LlmAdapter, model: string) => {
      const chunks: LlmChunk[] = [];
      for await (const chunk of adapter.generate(request(model))) chunks.push(chunk);
      return chunks.filter((c) => c.type === "stop" || c.type === "usage").map((c) =>
        c.type === "stop" ? c.reason : "usage"
      );
    };
    assertEquals(await stops(anthropic, "claude"), ["length", "usage"]);
    assertEquals(await stops(gemini, "gemini"), ["length", "usage"]);
    assertEquals(await stops(openaiResponses, "gpt"), ["length", "usage"]);
    assertEquals(await stops(openaiCompletions, "chat"), ["length", "usage"]);
    assertEquals(await stops(openaiCompletions, "chat"), ["end"]);
  } finally {
    await http.close();
  }
});

test("Gemini cut off thinking, unsigned: its thoughts go back as text, it's told to answer, and answers", async () => {
  const http = await server([
    () =>
      new Response(sse([
        {
          candidates: [{
            content: {
              parts: [{ text: "**Weighing it**\nThe second way is shorter.", thought: true }],
            },
          }],
        },
        {
          candidates: [{ content: { parts: [{ text: "" }] }, finishReason: "MAX_TOKENS" }],
          usageMetadata: {
            promptTokenCount: 10,
            candidatesTokenCount: 3,
            thoughtsTokenCount: 29997,
          },
        },
      ])),
    () =>
      new Response(sse([{
        candidates: [{
          content: { parts: [{ text: "Take the second way.", thoughtSignature: "s1" }] },
          finishReason: "STOP",
        }],
        usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 5, thoughtsTokenCount: 100 },
      }])),
  ]);
  const uses: ModelUse[] = [];
  try {
    const got = await complete(
      reach({ google: { baseURL: http.url, apiKey: "k" } }, uses),
      {
        model: { model: "google/gemini-4-carbon", effort: "high", maxTokens: 30000 },
        messages: ask,
        tags: { thread: "t1" },
      },
    );
    assertEquals([got.text, got.stop], ["Take the second way.", "end"]);
    assertEquals(got.state, { by: "google/gemini-4-carbon", data: { text: "s1" } });
    // The same model at the same effort, with what it thought, and told to answer.
    const [first, again] = http.bodies as {
      contents: { role: string; parts: { text?: string }[] }[];
      generationConfig: { thinkingConfig: { thinkingLevel: string } };
    }[];
    assertEquals(first.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
    assertEquals(again.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
    assertEquals(again.contents.map((c) => c.role), ["user", "model", "user"]);
    assert(again.contents[1].parts[0].text!.endsWith("The second way is shorter."));
    assertEquals(again.contents[2].parts, [{ text: OUT_OF_ROOM }]);
    // Both metered; the first says it stopped at its limit.
    assertEquals(uses.map((u) => [u.quantities.output, u.tags?.stop]), [
      [30000, "length"],
      [105, undefined],
    ]);
  } finally {
    await http.close();
  }
});

test("Claude cut off thinking: its signed thinking goes back with the call that tells it to answer", async () => {
  const thinking = { type: "thinking", thinking: "Two routes. ", signature: "sig" };
  const http = await server([
    () =>
      new Response(sse([
        { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 1 } } },
        {
          type: "content_block_start",
          index: 0,
          content_block: { type: "thinking", thinking: "" },
        },
        {
          type: "content_block_delta",
          index: 0,
          delta: { type: "thinking_delta", thinking: "Two routes. " },
        },
        {
          type: "content_block_delta",
          index: 0,
          delta: { type: "signature_delta", signature: "sig" },
        },
        { type: "content_block_stop", index: 0 },
        {
          type: "message_delta",
          delta: { stop_reason: "max_tokens" },
          usage: { output_tokens: 32000 },
        },
        { type: "message_stop" },
      ], true)),
    () =>
      new Response(sse([
        { type: "message_start", message: { usage: { input_tokens: 20, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text: "Route two." },
        },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 4 } },
        { type: "message_stop" },
      ], true)),
  ]);
  try {
    const chunks: LlmChunk[] = [];
    for await (
      const chunk of generate(reach({ anthropic: { baseURL: http.url, apiKey: "k" } }), {
        model: { model: "anthropic/claude-fable-5-2", effort: "max" },
        messages: ask,
      })
    ) chunks.push(chunk);
    // Only the answer's state and stop come out: the cut-off call's are its own.
    assertEquals(chunks.filter((c) => c.type === "text").map((c) => c.type === "text" && c.text), [
      "Route two.",
    ]);
    assertEquals(chunks.filter((c) => c.type === "state"), []);
    assertEquals(chunks.filter((c) => c.type === "stop"), [{ type: "stop", reason: "end" }]);
    const again = http.bodies[1] as {
      messages: { role: string; content: Record<string, unknown>[] }[];
      output_config?: { effort: string };
    };
    assertEquals(again.output_config?.effort, "max");
    assertEquals(again.messages.map((m) => m.role), ["user", "assistant", "user"]);
    assertEquals(again.messages[1].content, [thinking]);
    assertEquals(again.messages[2].content.map((b) => b.text), [OUT_OF_ROOM]);
  } finally {
    await http.close();
  }
});

test("cut off twice, it's asked once more an effort lower; the catalog says which", async () => {
  scripted.length = 0;
  script = (_, n) => n < 3 ? cutOff(`thought ${n}`) : answer("Done.");
  const uses: ModelUse[] = [];
  const got = await complete(reach({ p: { adapter: "p", catalog: "google" } }, uses), {
    model: { model: "p/gemini-4-carbon", effort: "high" },
    messages: ask,
  });
  assertEquals(got.text, "Done.", "the blank it wrote first, cut off, isn't part of it");
  assertEquals(scripted.map((r) => r.effort), ["high", "high", "medium"]);
  // Each goes with the last call's thought, and the words telling it to answer.
  assertEquals(
    scripted[2].messages.slice(1),
    [
      { role: "assistant", state: { by: "p/gemini-4-carbon", data: "thought 2" } },
      { role: "user", text: OUT_OF_ROOM },
    ],
  );
  assertEquals(uses.map((u) => u.tags?.stop), ["length", "length", undefined]);

  assertEquals(lowerEffort("low", { reasoning: { effort: ["low", "medium", "high"] } }), undefined);
  assertEquals(
    lowerEffort("low", { reasoning: { toggle: true, effort: ["low", "high"] } }),
    "none",
  );
  assertEquals(lowerEffort("high", { reasoning: { budget: { max: 4096 } } }), "medium");
  assertEquals(lowerEffort(undefined, { reasoning: { effort: ["low", "high"] } }), undefined);
  assertEquals(lowerEffort("high", undefined), undefined);
});

test("still out of room, the next model answers; the last one out of room fails, for good", async () => {
  scripted.length = 0;
  script = (request) =>
    request.connection.model === "gemini-4-carbon" ? cutOff("thought") : answer("From the next.");
  const uses: ModelUse[] = [];
  const at = reach({ p: { adapter: "p", catalog: "google" } }, uses);
  // At its lowest effort already: told to answer once, then the next.
  const got = await complete(at, {
    model: [{ model: "p/gemini-4-carbon", effort: "low" }, "p/other"],
    messages: ask,
  });
  assertEquals(got.text, "From the next.");
  assertEquals(scripted.map((r) => [r.connection.model, r.effort]), [
    ["gemini-4-carbon", "low"],
    ["gemini-4-carbon", "low"],
    ["other", undefined],
  ]);
  assertEquals(uses.at(-1)?.tags, { fallback: "p/gemini-4-carbon", fallbackWhy: "out_of_room" });

  scripted.length = 0;
  const error = await assertRejects(() =>
    complete(at, { model: { model: "p/gemini-4-carbon", effort: "medium" }, messages: ask })
  ) as Error & { code?: string; final?: boolean };
  assertEquals([error.code, error.final], ["out_of_room", true]);
  assertEquals(scripted.map((r) => r.effort), ["medium", "medium", "low"]);
});

test("an answer cut short at its limit is the answer: it isn't asked again", async () => {
  scripted.length = 0;
  script = () => [
    { type: "text", text: "Half an ans" },
    { type: "stop", reason: "length" },
    { type: "usage", input: 1, output: 9 },
  ];
  const got = await complete(reach({ p: { adapter: "p", catalog: false } }), {
    model: "p/m",
    messages: ask,
  });
  assertEquals([got.text, got.stop, scripted.length], ["Half an ans", "length", 1]);
});
