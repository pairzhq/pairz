/**
 * Boards' limits, as their inputs' types say them: a schema made from a type can't name a
 * constant, so each type writes its value out. This keeps the two alike: how many columns and
 * fields a board has, and options a choice has, made or changed.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { boards } from "../../features/boards/mod.ts";
import { MOST_FIELDS, MOST_OPTIONS } from "../../features/boards/lib/board-fields.ts";
import { MOST_COLUMNS } from "../../features/boards/lib/columns.ts";

type Schema = { properties?: Record<string, Schema>; items?: Schema; maxItems?: number };

/** An Action's input, as boards declares it. */
const input = (action: string) => boards.actions?.[action]?.input as Schema;

test("boards: a board's columns, made or changed, are at most MOST_COLUMNS", () => {
  assert.equal(input("board.create").properties?.columns.maxItems, MOST_COLUMNS);
  assert.equal(input("board.update").properties?.columns.maxItems, MOST_COLUMNS);
});

test("boards: its fields, and a choice's options, are at most MOST_FIELDS and MOST_OPTIONS", () => {
  for (const action of ["board.create", "board.update"]) {
    const fields = input(action).properties?.fields;
    assert.equal(fields?.maxItems, MOST_FIELDS, action);
    assert.equal(fields?.items?.properties?.options.maxItems, MOST_OPTIONS, action);
  }
});
