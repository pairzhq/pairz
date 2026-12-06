/**
 * Tool results as a model reads them (Patricia's Gemini Neon failures,
 * 2026-12-05): a browser's screenshot, a data URL in a tool result, went to
 * the model as text, millions of characters each, until Google refused the
 * prompt. Now an image in a result goes as a file after the results, one too
 * large as a note, and a long result's text is cut, saying how to read on.
 */
import { assert, assertEquals } from "@std/assert";
import type { LlmAdapter, LlmMessage, LlmRequest } from "../mod.ts";
import { complete } from "../shared/generate.ts";
import { RESULTS, toolResults, unfiled } from "../shared/results.ts";
import { test } from "../../../testing/mod.ts";

/** A screenshot as the browser tool returns it: about `bytes` of PNG, as a data URL. */
const shot = (bytes: number) => `data:image/png;base64,${"A".repeat(Math.ceil(bytes * 4 / 3))}`;

/** Her turn, as it was kept: three screenshots, 1.74 MB, 0.73 MB and 7.3 MB. */
const patricia: LlmMessage[] = [
  { role: "user", text: "Faça o site da escola." },
  {
    role: "assistant",
    toolCalls: [
      { id: "call-a", name: "browser", input: {} },
      { id: "call-b", name: "browser", input: {} },
      { id: "call-c", name: "browser", input: {} },
    ],
  },
  {
    role: "tool",
    toolCallId: "call-a",
    text: JSON.stringify({ mime: "image/png", dataUrl: shot(1_740_000) }),
  },
  {
    role: "tool",
    toolCallId: "call-b",
    text: JSON.stringify({ mime: "image/png", dataUrl: shot(730_000) }),
  },
  {
    role: "tool",
    toolCallId: "call-c",
    text: `page checked\n${JSON.stringify({ mime: "image/png", dataUrl: shot(7_300_000) })}`,
  },
];

const total = (messages: LlmMessage[]) => messages.reduce((n, m) => n + (m.text?.length ?? 0), 0);

test("screenshots in tool results go as images, not text; one too large is named", () => {
  const out = toolResults(patricia);
  const results = out.filter((m) => m.role === "tool");
  assertEquals(results.length, 3);
  for (const r of results) assert(!r.text.includes(";base64,"), "no base64 in a result's text");
  assert(total(out) < 5_000, `the text is small now: ${total(out)} characters`);
  const after = out.at(-1)!;
  assertEquals(after.role, "user");
  const files = after.role === "user" ? after.files ?? [] : [];
  assertEquals(files.map((f) => f.type), ["image/png", "image/png"]);
  assert(
    (after.text ?? "").includes("isn't shown: it's too large"),
    "the 7.3 MB one is named, not sent",
  );
  // Every message before is as it was: only results change, and the files follow them.
  assertEquals(out.slice(0, 2), patricia.slice(0, 2));
});

test("a long result is cut, saying how long it is and how to read on", () => {
  const long = "x".repeat(RESULTS.chars * 3);
  const [, cut] = toolResults([
    { role: "assistant", toolCalls: [{ id: "c1", name: "t", input: {} }] },
    { role: "tool", toolCallId: "c1", text: long },
  ]);
  assert(cut.text!.length < RESULTS.chars + 400);
  assert(cut.text!.includes(`this result is ${long.length} characters`));
  assert(cut.text!.includes(`read_tool_result with call "c1"`));
  // Short ones go as they are, the same object.
  const short: LlmMessage = { role: "tool", toolCallId: "c2", text: "ok" };
  assertEquals(toolResults([short])[0], short);
});

test("a result read again (read_tool_result) has the same text, files taken out, as a call cut", () => {
  const text = `before ${shot(1000)} after`;
  const once = unfiled(text, "c9");
  assertEquals(once.files.length, 1);
  assertEquals(once.text, unfiled(text, "c9").text);
  assert(once.text.startsWith("before [file ") && once.text.endsWith(" after"));
  // A data URL of a kind no model reads stays as it is.
  assertEquals(unfiled("data:text/plain;base64,QUJD", "c9").files, []);
});

test("through a model call, every provider gets her turn without the screenshots' text", async () => {
  const seen: LlmRequest[] = [];
  const recorder: LlmAdapter = {
    async *generate(request) {
      seen.push(request);
      yield { type: "text", text: "Pronto." };
      yield { type: "stop", reason: "end" };
      yield { type: "usage", input: 1, output: 1 };
    },
  };
  const got = await complete({
    resources: { provider: { p: { adapter: "p", catalog: "google" } } },
    adapters: { llm: { p: recorder } },
    signal: new AbortController().signal,
  } as never, { model: "p/gemini-4-carbon", messages: patricia });
  assertEquals(got.text, "Pronto.");
  const sent = seen[0].messages;
  assert(total(sent) < 5_000, `sent ${total(sent)} characters of text, not millions`);
  assert(!sent.some((m) => m.text?.includes(";base64,")));
});
