/**
 * `hidden` hides every layout piece the toolkit's guide lists ("Laying out a screen") as a whole:
 * each one's other props are its element's, so `hidden` reaches its outer element, and the page's
 * base hides that whatever display the piece's own rule gives it. A piece the guide adds to the
 * table is held to the same.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { readFileSync } from "node:fs";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import BASE from "../style.css.ts";
import { loadTsx } from "./load-tsx.ts";

const web: Record<string, unknown> = await loadTsx(() => import("../mod.ts"));
// Read as LF: a Windows checkout gives the guide CRLF line ends.
const guide = readFileSync(
  new URL("../../../docs/guides/the-web-toolkit.md", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

/** The pieces the guide's layout table names in its first column. */
const section = guide.slice(guide.indexOf("## Laying out a screen"));
const layout = section.slice(0, section.indexOf("\n\n", section.indexOf("\n| Piece")))
  .split("\n").filter((line) => line.startsWith("| `"))
  .flatMap((line) => [...line.split("|")[1].matchAll(/`(\w+)`/g)].map(([, name]) => name));

/** What a piece can't be drawn without. */
const needs: Record<string, object> = { ListGroup: { items: [] } };

test("hidden reaches the outer element of every layout piece, and the base hides it", () => {
  assert(layout.length > 0, "the guide's layout table");
  const shown = layout.filter((name) => {
    const piece = web[name] as FunctionComponent<{ hidden: boolean }>;
    const html = renderToStaticMarkup(createElement(piece, { ...needs[name], hidden: true }))
      .replace(/<style[\s\S]*?<\/style>/g, "");
    const outer = html.match(/^<[^>]+>/)?.[0] ?? "";
    return !(outer.includes(' hidden=""') && outer.includes('class="pairz-'));
  });
  assertEquals(shown, []);
  assertStringIncludes(BASE, ':where([class*="pairz-"])[hidden] { display: none !important; }');
});
