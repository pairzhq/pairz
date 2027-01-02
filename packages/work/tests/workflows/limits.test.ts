/**
 * Workflows' limits, as their inputs' types say them: a schema made from a type can't name a
 * constant, so each type writes its value out. This keeps the two alike: how many columns a
 * workflow has, made or changed.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { workflows } from "../../features/workflows/mod.ts";
import { MOST_COLUMNS } from "../../features/workflows/lib/columns.ts";

type Schema = { properties?: Record<string, Schema>; maxItems?: number };

/** An Action's input, as workflows declares it. */
const input = (action: string) => workflows.actions?.[action]?.input as Schema;

test("workflows: a workflow's columns, made or changed, are at most MOST_COLUMNS", () => {
  assert.equal(input("workflow.create").properties?.columns.maxItems, MOST_COLUMNS);
  assert.equal(input("workflow.update").properties?.columns.maxItems, MOST_COLUMNS);
});
