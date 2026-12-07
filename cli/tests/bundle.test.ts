/**
 * `pairz bundle <entry> --out <file.json> [--single]`: the browser's code,
 * bundled ahead of time, written as the JSON a page's `code` takes (split
 * where it imports lazily, or one file).
 */
import { assert, assertEquals } from "@std/assert";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundleTo } from "../bundle.ts";
import { tempDir, test } from "../../testing/mod.ts";

test("pairz bundle: the code as a page's `code` takes it, split or as one file", async () => {
  const dir = tempDir();
  writeFileSync(join(dir, "entry.ts"), 'export const later = () => import("./later.ts");\n');
  writeFileSync(join(dir, "later.ts"), "export const x: number = 1;\n");
  await bundleTo(dir, "entry.ts", "dist/page.json");
  await bundleTo(dir, "entry.ts", "dist/widget.json", { single: true });
  const page = JSON.parse(readFileSync(join(dir, "dist/page.json"), "utf8"));
  const widget = JSON.parse(readFileSync(join(dir, "dist/widget.json"), "utf8"));
  assertEquals(page.entry, "entry.js");
  assertEquals(Object.keys(page.files).length, 2);
  assert(Object.keys(page.files).some((name) => name.startsWith("later-")));
  assertEquals(Object.keys(widget.files), ["entry.js"]);
});
