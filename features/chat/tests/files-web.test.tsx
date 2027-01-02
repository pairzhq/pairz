/**
 * A space's Files (`chat.files`): every file its conversations' messages
 * sent, newest first, each saying who sent it and where, opening the message
 * it came with (`#m-<id>`) and downloading; filters by who and where, and a
 * search by name. It reads only sent messages of the space (an agent's
 * private steps never), as the reader reaches them; with none, it says what
 * comes there. In Portuguese too.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setWords } from "../../../hosts/web/mod.ts";
import { wordsOf } from "../../../hosts/web/words.ts";
import { ptBR } from "../../../hosts/web/pt-br/mod.ts";
import { test } from "../../../testing/mod.ts";
import { chatWeb } from "../web.ts";
import { filesView, iconOf, named, sentIn, sentPath } from "../lib/web/files.tsx";
import { starterOf } from "../lib/threads.ts";

const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);

const file = (id: string, name: string, type = "application/pdf", size = 2048) => ({
  id,
  name,
  type,
  size,
});

const MESSAGES = [
  {
    _id: "m1",
    thread: starterOf("s1"),
    in: "s1",
    from: "ana",
    at: "2026-12-20T10:00:00.000Z",
    files: [file("f1", "brief.pdf")],
  },
  {
    _id: "m2",
    thread: "launch",
    in: "s1",
    from: "maya",
    at: "2026-12-21T10:00:00.000Z",
    files: [file("f2", "chart.png", "image/png"), file("f3", "notes.txt", "text/plain", 12)],
  },
];

const THREADS = [
  { _id: starterOf("s1"), title: "general", channel: true, in: ["s1"] },
  { _id: "launch", title: "Launch plan", channel: true, in: ["s1"] },
];

const TEAM = { here: ["maya"], default: ["maya"], agents: { maya: { name: "Maya" } } };

/** A View context: what Files reads, and what it asked for. */
function viewCtx(messages: unknown[]) {
  const asked: [string, unknown, unknown][] = [];
  const ctx = {
    hints: {},
    resources: {},
    viewer: { name: "bob" },
    db: {
      collection: (name: string) => ({
        find: (filter: unknown, options: unknown) => {
          asked.push([name, filter, options]);
          return { value: THREADS };
        },
        query: (query: string, params: unknown) => {
          asked.push([name, query, params]);
          return { value: name === "message" ? messages : TEAM };
        },
      }),
    },
  };
  // deno-lint-ignore no-explicit-any
  return { ctx: ctx as any, asked };
}

test("files sent, newest first, each with who sent it, where, and the message it came with", () => {
  const { ctx, asked } = viewCtx(MESSAGES);
  const drawn = html(filesView({ _id: "s1" }, ctx));
  // What was sent in the space's conversations, and what those are called.
  assertEquals(asked.filter(([name]) => name === "message"), [
    ["message", "files", { in: "s1", limit: 500 }],
  ]);
  const order = ["chart.png", "notes.txt", "brief.pdf"].map((n) => drawn.indexOf(n));
  assert(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), drawn);
  assertStringIncludes(drawn, "Maya in #Launch plan");
  assertStringIncludes(drawn, "ana in #general");
  // Each opens its message in its conversation, and downloads.
  assertStringIncludes(drawn, `href="/thread/launch?in=s1#m-m2"`);
  assertStringIncludes(drawn, `href="/thread/${encodeURIComponent(starterOf("s1"))}?in=s1#m-m1"`);
  assertStringIncludes(drawn, `href="/files/f1?download=1"`);
  // Filters: who sent one, and where.
  for (const option of ["Anyone", "Maya", "ana", "Every conversation", "#general"]) {
    assertStringIncludes(drawn, `>${option}</option>`);
  }
});

test("with none sent yet, it says what comes there; in Portuguese too", () => {
  const { ctx } = viewCtx([]);
  assertStringIncludes(html(filesView({ _id: "s1" }, ctx)), "No files yet");
  setWords(wordsOf([ptBR, chatWeb]));
  try {
    const pt = html(filesView({ _id: "s1" }, viewCtx(MESSAGES).ctx));
    assertStringIncludes(pt, "Maya em #Launch plan");
    assertStringIncludes(pt, "Todas as conversas");
    assertStringIncludes(html(filesView({ _id: "s1" }, viewCtx([]).ctx)), "Nenhum arquivo ainda");
  } finally {
    setWords(wordsOf([chatWeb]));
  }
});

test("a file's row: its icon, a search by every word, and its message's address", () => {
  assertEquals([iconOf("image/png"), iconOf("audio/webm"), iconOf("text/plain")], [
    "image",
    "waveform",
    "file",
  ]);
  assert(named("Relatório Final.pdf", "relatorio final"));
  assert(!named("brief.pdf", "brief chart"));
  assertEquals(sentPath({ thread: "t 1", message: "m/2" }, "s1"), "/thread/t%201?in=s1#m-m%2F2");
  assertEquals(sentIn(MESSAGES).map((f) => f.id), ["f2", "f3", "f1"]);
});
