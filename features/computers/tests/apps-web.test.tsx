/**
 * A space's Apps (`computer.apps`): what its computers serve, one row each,
 * named by its job (else where it's published, else its port), with its
 * preview's address and, published, where; with none yet, how one comes.
 * In Portuguese too.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setWords } from "../../../hosts/web/mod.ts";
import { wordsOf } from "../../../hosts/web/words.ts";
import { ptBR } from "../../../hosts/web/pt-br/mod.ts";
import { test } from "../../../testing/mod.ts";
import { computersWeb } from "../web.ts";
import { appName, appsView } from "../lib/web/apps.tsx";

const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);
const at = "2026-12-22T10:00:00.000Z";

const preview = (id: string, more: Record<string, unknown> = {}) => ({
  _id: id,
  computer: "c1",
  space: "s1",
  folder: "/w",
  who: "agent:maya",
  port: 3000,
  by: "ana",
  visibility: "members",
  at,
  url: `https://${id}.preview.example`,
  ...more,
});

function viewCtx(previews: unknown[]) {
  const asked: [string, string, unknown][] = [];
  const ctx = {
    hints: {},
    resources: {},
    viewer: { name: "ana" },
    call: () => Promise.resolve({}),
    db: {
      collection: (name: string) => ({
        query: (query: string, params: unknown) => {
          asked.push([name, query, params]);
          return { value: previews };
        },
      }),
    },
  };
  // deno-lint-ignore no-explicit-any
  return { ctx: ctx as any, asked };
}

test("one row per app: its name, its preview's address", () => {
  const { ctx, asked } = viewCtx([
    preview("k3x9-preview", { title: "Launch site" }),
    preview("p7q2-preview", { port: 5173 }),
  ]);
  const drawn = html(appsView({ _id: "s1" }, ctx));
  assertEquals(asked[0], ["preview", "here", { in: "s1" }]);
  assertStringIncludes(drawn, "Launch site");
  assertStringIncludes(drawn, "Port 5173");
  assertStringIncludes(drawn, "k3x9-preview.preview.example");
  assert(drawn.indexOf("Launch site") < drawn.indexOf("Port 5173"), drawn);
});

test("an app's name: its job's, else where it's published, else its port", () => {
  assertEquals(appName({ title: "Launch site", name: "launch", port: 3000 }), "Launch site");
  assertEquals(appName({ name: "launch", port: 3000 }), "launch");
  assertEquals(appName({ port: 3000 }), "Port 3000");
});

test("with none yet, it says how one comes; in Portuguese too", () => {
  assertStringIncludes(html(appsView({ _id: "s1" }, viewCtx([]).ctx)), "No apps yet");
  setWords(wordsOf([ptBR, computersWeb]));
  try {
    assertStringIncludes(html(appsView({ _id: "s1" }, viewCtx([]).ctx)), "Nenhum app ainda");
  } finally {
    setWords(wordsOf([computersWeb]));
  }
});
