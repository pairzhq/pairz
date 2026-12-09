/**
 * A conversation starts with the user (South's Gemini 400s, 2026-12-05): a
 * subthread carries over its channel's latest 50 messages, and that window
 * opened on one of South's own tool calls from an earlier turn. Gemini
 * refused it: "function call turn comes immediately after a user turn or
 * after a function response turn". Now results cut from their calls go, and
 * a model's first message follows a line saying what's left out.
 */
import { assertEquals } from "@std/assert";
import type { LlmMessage } from "../mod.ts";
import { gemini } from "../adapters/llm/gemini.ts";
import { answerable, LEFT_OUT } from "../shared/types.ts";
import { serve, test } from "../../../testing/mod.ts";

/** South's window, as it opened: mid-turn, then the message it was asked in. */
const window: LlmMessage[] = [
  { role: "tool", toolCallId: "before", text: "a result whose call is cut off" },
  { role: "assistant", toolCalls: [{ id: "a", name: "append_document", input: {} }] },
  { role: "tool", toolCallId: "a", text: "ok" },
  { role: "assistant", text: "Done." },
  { role: "user", text: "west: South, check this." },
];

test("a window opening mid-turn starts with the user, without results cut from their calls", () => {
  assertEquals(answerable(window), [{ role: "user", text: LEFT_OUT }, ...window.slice(1)]);
  // One that starts with the user goes as it is.
  const whole = window.slice(4);
  assertEquals(answerable(whole), whole);
});

test("gemini gets a user turn first, its call after it and the result after the call", async () => {
  let body: { contents: { role: string; parts: Record<string, unknown>[] }[] } | undefined;
  const http = await serve(async (request) => {
    body = JSON.parse(await request.text());
    return new Response(
      `data: ${
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }],
        })
      }\n\n`,
    );
  });
  try {
    for await (
      const _ of gemini.generate({
        connection: { baseURL: http.url, apiKey: "k", model: "gemini-4-neon" },
        messages: window,
      })
    );
  } finally {
    await http.close();
  }
  const turns = body!.contents;
  assertEquals(turns.map((t) => t.role), ["user", "model", "user", "model", "user"]);
  assertEquals(turns[0].parts, [{ text: LEFT_OUT }]);
  assertEquals(Object.keys(turns[1].parts[0]).includes("functionCall"), true);
  assertEquals(Object.keys(turns[2].parts[0]), ["functionResponse"]);
});
