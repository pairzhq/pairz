/** Plugins' WORDS.md is the list its code defines, and `pluginsPtBr` says every key of it, no more. */
import { assertEquals } from "@std/assert";
import { readFileSync } from "node:fs";
import { test } from "pairz/testing";
import { keyed } from "pairz/testing/words";
import ptWords from "../features/plugins-pt-br/resources/words.ts";
import { PHRASES, wordsDoc } from "./words.ts";

test("WORDS.md lists its keys as defined (deno run -A packages/plugins/tests/words.ts)", () => {
  assertEquals(
    readFileSync(new URL("../WORDS.md", import.meta.url), "utf8").replace(/\r\n/g, "\n"),
    wordsDoc(),
  );
});

test("pluginsPtBr says every one of plugins' keys, and none it doesn't have", () => {
  const keys = Object.keys(
    Object.assign({}, ...Object.entries(PHRASES).map(([area, p]) => keyed(area, p))),
  ).sort();
  assertEquals(Object.keys(ptWords).sort(), keys);
});
