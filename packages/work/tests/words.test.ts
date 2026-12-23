/** Work's WORDS.md is the list its code defines, and `workPtBr` says every key of it, no more. */
import { assertEquals } from "@std/assert";
import { readFileSync } from "node:fs";
import { test } from "pairz/testing";
import { keyed } from "pairz/testing/words";
import ptWords from "../features/work-pt-br/resources/words.ts";
import { PHRASES, wordsDoc } from "./words.ts";

test("WORDS.md lists work's keys as defined (deno run -A packages/work/tests/words.ts)", () => {
  assertEquals(
    readFileSync(new URL("../WORDS.md", import.meta.url), "utf8").replace(/\r\n/g, "\n"),
    wordsDoc(),
  );
});

test("workPtBr says every one of work's keys, and none it doesn't have", () => {
  const keys = Object.keys(
    Object.assign({}, ...Object.entries(PHRASES).map(([area, p]) => keyed(area, p))),
  ).sort();
  assertEquals(Object.keys(ptWords).sort(), keys);
});
