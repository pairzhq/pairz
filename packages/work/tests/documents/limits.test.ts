/**
 * Documents' limits, as their inputs' types say them: a schema made from a type can't name a
 * constant, so each type writes its value out. This keeps the two alike: a title (TITLE
 * characters) and a text (4 × LIMIT characters, LIMIT being in bytes), made, saved or renamed,
 * by a person or by an agent's tools.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { documents } from "../../features/documents/mod.ts";
import { LIMIT, TITLE } from "../../features/documents/lib/text.ts";

type Schema = { properties?: Record<string, Schema>; maxLength?: number };

/** An Action's input, as documents declares it. */
const input = (action: string) => documents.actions?.[action]?.input as Schema;

test("documents: a title is at most TITLE characters, a text 4 × LIMIT", () => {
  for (const action of ["document.create", "document.save", "document.rename"]) {
    assert.equal(input(action).properties?.title.maxLength, TITLE, action);
  }
  for (const action of ["document.create", "document.save"]) {
    assert.equal(input(action).properties?.text.maxLength, 4 * LIMIT, action);
  }
});

test("documents: an agent's tools take a title of TITLE characters, a text of 4 × LIMIT", () => {
  const tools = documents.resources?.tools as Record<string, { input?: Schema }>;
  const tool = (name: string) => tools[name].input?.properties;
  assert.equal(tool("write_document")?.title.maxLength, TITLE);
  for (const name of ["write_document", "append_document"]) {
    assert.equal(tool(name)?.text.maxLength, 4 * LIMIT, name);
  }
});
