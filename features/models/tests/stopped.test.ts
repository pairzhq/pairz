/**
 * A reply cut short, by each provider's API: a connection that breaks, an
 * error in the middle, or whoever asked stopping it. What it used is what its
 * provider had said by then: Anthropic counts the prompt as it starts, Gemini
 * in every piece, and OpenAI (its Responses and every API like its Chat
 * Completions) only at the end. With nothing said, the call is told as
 * `failed`, with no quantities. Embeddings and transcriptions that fail say so
 * too.
 */
import { assertEquals, assertRejects } from "@std/assert";
import {
  createRuntime,
  defineAction,
  defineFeature,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type ModelUse } from "../mod.ts";
import { serve, test } from "../../../testing/mod.ts";

/** Each API's first pieces: some words, and what it says of what it used by then. */
const STARTS: Record<string, { path: string; events: Record<string, unknown>[] }> = {
  anthropic: {
    path: "/messages",
    events: [
      { type: "message_start", message: { usage: { input_tokens: 40, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hel" } },
    ],
  },
  gemini: {
    path: "/models/m:streamGenerateContent",
    events: [
      {
        candidates: [{ content: { parts: [{ text: "Hel" }] } }],
        usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 3 },
      },
    ],
  },
  openai: {
    path: "/responses",
    events: [{ type: "response.output_text.delta", delta: "Hel" }],
  },
  "openai-compatible": {
    path: "/chat/completions",
    events: [{ choices: [{ delta: { content: "Hel" } }] }],
  },
};
/** How each says, in the middle, that it failed. */
const ERRORS: Record<string, Record<string, unknown>> = {
  anthropic: { type: "error", error: { message: "overloaded" } },
  gemini: { error: { message: "overloaded" } },
  openai: { type: "response.failed", response: { error: { message: "overloaded" } } },
  "openai-compatible": { error: { message: "overloaded" } },
};
/** What's known of what each used, cut short after its first pieces. */
const KNOWN: Record<string, Partial<ModelUse>> = {
  anthropic: { quantities: { input: 40, output: 1 } },
  gemini: { quantities: { input: 40, output: 3 } },
  openai: { quantities: {}, failed: true },
  "openai-compatible": { quantities: {}, failed: true },
};

/** A provider that starts an answer, as every API above, then fails (`fails`), or says no more. */
async function provider(fails = false) {
  const encoder = new TextEncoder();
  return await serve((request) => {
    const { pathname } = new URL(request.url);
    const found = Object.entries(STARTS).find(([, { path }]) => pathname.endsWith(path));
    if (!found) return new Response("no", { status: 500 });
    const [name, { events }] = found;
    return new Response(
      new ReadableStream({
        start(controller) {
          for (const event of fails ? [...events, ERRORS[name]] : events) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          }
          if (fails) controller.close();
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    );
  });
}

async function started(url: string) {
  const uses: ModelUse[] = [];
  const begun = Promise.withResolvers<void>();
  const app = defineFeature({
    name: "app",
    resources: {
      provider: Object.fromEntries(
        Object.keys(STARTS).map((adapter) => [
          adapter === "openai-compatible" ? "chat" : adapter,
          { adapter, baseURL: url, apiKey: "k", catalog: "none", retry: 0 },
        ]),
      ),
      modelUse: { heard: { used: (_: unknown, use: ModelUse) => void uses.push(use) } },
    },
    actions: {
      ask: defineAction({
        input: {
          type: "object",
          properties: { model: { type: "string" }, leave: { type: "boolean" } },
          required: ["model"],
        },
        run: async (ctx, { model, leave }) => {
          const answer = await ctx.call<AsyncIterable<{ type: string }>>("llm.stream", {
            model,
            messages: [{ role: "user", text: "hi" }],
            tags: { purpose: "x" },
          });
          for await (const chunk of answer) {
            if (chunk.type !== "text") continue;
            begun.resolve();
            // Whoever asked has read enough.
            if (leave) break;
          }
        },
      }),
    },
  });
  const runtime = await createRuntime({ store: memoryStore(), features: [models, app] });
  /** `said`: its first words came. */
  return { runtime, uses, said: begun.promise };
}

const modelOf = (adapter: string) => `${adapter === "openai-compatible" ? "chat" : adapter}/m`;
const told = (adapter: string): ModelUse[] => [{
  type: "llm",
  subject: modelOf(adapter),
  tags: { purpose: "x" },
  ...KNOWN[adapter] as Pick<ModelUse, "quantities">,
}];
const bare = (uses: ModelUse[]) => uses.map(({ catalog: _, ...use }) => use);

for (const adapter of Object.keys(STARTS)) {
  const model = modelOf(adapter);
  test(`${adapter}: a reply cut short tells what its provider had said, or that it failed`, async () => {
    const api = await provider(true);
    const { runtime, uses } = await started(api.url);
    try {
      await assertRejects(() => runtime.call("ask", { model }), Error, "overloaded");
      assertEquals(bare(uses), told(adapter), "an error in the middle");
    } finally {
      await runtime.close();
      await api.close();
    }
    const cut = await provider();
    const again = await started(cut.url);
    try {
      const call = again.runtime.call("ask", { model });
      call.catch(() => {});
      await again.said;
      // The connection goes.
      await cut.close();
      await assertRejects(() => call);
      assertEquals(bare(again.uses), told(adapter), "a connection that breaks");
    } finally {
      await again.runtime.close();
    }
  });

  test(`${adapter}: a reply its asker stopped tells the same; one left unread, that it failed`, async () => {
    const api = await provider();
    const { runtime, uses, said } = await started(api.url);
    try {
      const call = runtime.call("ask", { model }, { id: "c1" });
      call.catch(() => {});
      await said;
      assertEquals(await runtime.cancel({ call: "c1" }), true);
      await assertRejects(() => call);
      assertEquals(bare(uses), told(adapter), "stopped");
      uses.length = 0;
      await runtime.call("ask", { model, leave: true });
      assertEquals(bare(uses), [{
        type: "llm",
        subject: model,
        tags: { purpose: "x" },
        quantities: {},
        failed: true,
      }], "left");
    } finally {
      await runtime.close();
      await api.close();
    }
  });
}
