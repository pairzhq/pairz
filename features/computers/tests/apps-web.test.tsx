/**
 * A space's Apps (`computer.apps`): what was published from its computers,
 * one row each, named by its job (else the name it's published under), with
 * its address; a preview that isn't published isn't there. One opened: its
 * addresses, its logs (or why there are none for the person) and variables.
 * With none yet, how one comes. In Portuguese too.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setWords } from "../../../hosts/web/mod.ts";
import { wordsOf } from "../../../hosts/web/words.ts";
import { ptBR } from "../../../hosts/web/pt-br/mod.ts";
import { test } from "../../../testing/mod.ts";
import { computersWeb } from "../web.ts";
import { appsView } from "../lib/web/apps.tsx";

const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);
const text = (markup: string) =>
  markup.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    .trim();
const at = "2026-12-22T10:00:00.000Z";

const preview = (id: string, more: Record<string, unknown> = {}) => ({
  _id: id,
  computer: "c1",
  space: "s1",
  folder: "/w",
  who: "agent:maya",
  port: 3000,
  job: "j1",
  by: "ana",
  visibility: "members",
  at,
  url: `https://${id}.preview.example/`,
  ...more,
});

const app = (id: string, name: string, more: Record<string, unknown> = {}) =>
  preview(id, { name, visibility: "link", published: at, urls: [`https://${name}.app/`], ...more });

const desk = (more: Record<string, unknown> = {}) => ({
  _id: "d1",
  in: "s1",
  computer: "c1",
  owner: "ana",
  folder: "acme",
  online: true,
  name: "Laptop",
  at,
  ...more,
});

/** Apps, drawn over these previews; `item`, one opened, by someone who `can` in the space. */
function draw(
  previews: unknown[],
  { item, can = ["read", "write"], desks = [desk()] }: {
    item?: string;
    can?: string[];
    desks?: unknown[];
  } = {},
): string {
  const reads: Record<string, unknown> = {
    "preview.here": previews,
    "space.reached": [{ _id: "s1", name: "Acme", kind: "shared", can }],
    "desk.here": desks,
    "computer.mine": [],
    "thread.agents": { agents: {} },
  };
  const ctx = {
    hints: item ? { item } : {},
    resources: {},
    viewer: { name: "bob" },
    call: () => Promise.resolve({}),
    db: {
      collection: (name: string) => ({
        query: (query: string) => ({ value: reads[`${name}.${query}`] }),
        find: () => ({ value: [] }),
      }),
    },
  };
  // deno-lint-ignore no-explicit-any
  return html(appsView({ _id: "s1" }, ctx as any));
}

test("one row per app published, the latest first: its name, where it is", () => {
  const drawn = draw([
    preview("k3x9-preview", { title: "Draft" }),
    app("p7q2-preview", "launch", { title: "Launch site" }),
    app("z1w8-preview", "shop", { published: "2026-12-23T10:00:00.000Z" }),
  ]);
  const said = text(drawn);
  assertStringIncludes(said, "Launch site launch.app");
  assert(said.indexOf("shop.app") < said.indexOf("Launch site"), said);
  assertStringIncludes(said, "Published by");
  // One that isn't published is a preview, on its computer.
  assert(!said.includes("Draft"), said);
});

test("an app's own screen: its addresses, logs and variables; who can't see its logs, and why", () => {
  const published = [app("p7q2-preview", "launch", { title: "Launch site" })];
  const opened = (more: Parameters<typeof draw>[1] = {}) =>
    text(draw(published, { item: "p7q2-preview", ...more }));
  const said = opened();
  assertStringIncludes(said, "Launch site");
  assertStringIncludes(said, "launch.app");
  assertStringIncludes(said, "Unpublish Take it away");
  assertStringIncludes(said, "Logs Variables");
  assertStringIncludes(opened({ can: ["read"] }), "Its logs are for those who can write");
  assertStringIncludes(opened({ desks: [desk({ online: false })] }), "Laptop is offline");
  assertStringIncludes(opened({ desks: [] }), "That computer isn");
  // An address to one that's gone says so.
  assertStringIncludes(text(draw(published, { item: "nope" })), "That app isn");
});

test("with none yet, it says how one comes; in Portuguese too", () => {
  const none = () => draw([preview("k3x9-preview")]);
  assertStringIncludes(none(), "No apps yet");
  setWords(wordsOf([ptBR, computersWeb]));
  try {
    assertStringIncludes(none(), "Nenhum app ainda");
  } finally {
    setWords(wordsOf([computersWeb]));
  }
});
