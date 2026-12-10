/**
 * Boards' limits, as their inputs' types say them: a schema made from a type can't name a
 * constant, so each type writes its value out. This keeps the two alike: how many columns a board
 * has, made or changed.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { boards } from "../../features/boards/mod.ts";
import { MOST_COLUMNS } from "../../features/boards/lib/columns.ts";

type Schema = { properties?: Record<string, Schema>; maxItems?: number };

/** An Action's input, as boards declares it. */
const input = (action: string) => boards.actions?.[action]?.input as Schema;

test("boards: a board's columns, made or changed, are at most MOST_COLUMNS", () => {
  assert.equal(input("board.create").properties?.columns.maxItems, MOST_COLUMNS);
  assert.equal(input("board.update").properties?.columns.maxItems, MOST_COLUMNS);
});
